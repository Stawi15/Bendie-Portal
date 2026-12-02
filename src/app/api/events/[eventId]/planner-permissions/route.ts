import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { requireEventWorkspaceAccess, isProductAvailableForEvent, canAdministerPlannerPermissions } from '@/lib/eventAuth';
import { resolveProvisioningPhase } from '@/lib/plannerOverview';
import { readPermissionStates } from '@/lib/plannerPermissions';
import { readCallerProfile } from '@/lib/callerProfile';

/**
 * Feature 042 — Team & access: every event team member's Bendie Planner access in one
 * read (GET only; never writes). Authorization steps 1–6 are copied inline from
 * `members/[memberId]/planner-permissions/route.ts` (the repo convention for these
 * routes: no shared helper, so an edit to one route can't silently change another):
 * authenticate → organisation → workspace admission → Planner available → provisioning
 * and link → `canAdministerPlannerPermissions`. The team is then read with the service
 * role, as the per-person route reads its target member (an organisation admin may be
 * RLS-blind to other members' rows), and all assignments come from ONE Planner query.
 * The response state shape is the per-person GET's.
 */

type TeamRow = {
  user_id: string;
  role: string;
  planner_permissions_configured_at: string | null;
  profiles: { email: string | null; full_name: string | null; avatar_url: string | null; planner_profile_id: string | null } | { email: string | null; full_name: string | null; avatar_url: string | null; planner_profile_id: string | null }[] | null;
};

export async function GET(_request: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  if (!eventId) return NextResponse.json({ error: 'event_not_found' }, { status: 404 });

  const cookieStore = await cookies();
  const authClient = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return cookieStore.getAll().map(({ name, value }) => ({ name, value }));
      },
      setAll() {
        // No session refresh needed for these handlers.
      },
    },
  });

  const {
    data: { user },
  } = await authClient.auth.getUser();
  if (!user) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });

  const { data: profile } = await readCallerProfile(user.id);

  const isPlatformAdmin = profile?.global_role === 'admin';
  let selectedOrganizationId: string | null = null;

  if (!isPlatformAdmin) {
    const { data: memberships, error: membershipsError } = await authClient
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .order('organization_id', { ascending: true });
    if (membershipsError) console.error('planner-permissions (list): organization_members lookup failed', membershipsError);
    const accessibleOrgIds = (memberships ?? []).map((m) => m.organization_id);
    const savedOrganizationId = profile?.current_organization_id ?? null;
    selectedOrganizationId = savedOrganizationId && accessibleOrgIds.includes(savedOrganizationId) ? savedOrganizationId : (accessibleOrgIds[0] ?? null);
  }

  if (!isPlatformAdmin && !selectedOrganizationId) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const hasWorkspaceAccess = await requireEventWorkspaceAccess(eventId, user.id, selectedOrganizationId, authClient);
  if (!hasWorkspaceAccess) {
    return NextResponse.json({ error: 'event_not_found' }, { status: 404 });
  }

  const { data: event } = await authClient
    .from('events')
    .select('organization_id, planner_provisioning_status, planner_provisioning_last_attempted_at, created_at')
    .eq('id', eventId)
    .maybeSingle();
  if (!event) {
    return NextResponse.json({ error: 'event_not_found' }, { status: 404 });
  }

  const productAvailable = await isProductAvailableForEvent(eventId, event.organization_id, 'planner', authClient);
  if (!productAvailable) {
    return NextResponse.json({ error: 'product_unavailable' }, { status: 403 });
  }

  const provisioningPhase = resolveProvisioningPhase(event);
  if (provisioningPhase !== 'needs-link-check') {
    return NextResponse.json({ ok: true, status: provisioningPhase });
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    console.error('planner-permissions (list): missing SUPABASE_SERVICE_ROLE_KEY');
    return NextResponse.json({ ok: true, status: 'backend_error' });
  }
  const portalAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: activeLink, error: linkError } = await portalAdmin
    .from('event_planner_links')
    .select('planner_event_id')
    .eq('event_id', eventId)
    .eq('is_active', true)
    .maybeSingle();
  if (linkError) {
    console.error('planner-permissions (list): event_planner_links lookup failed', linkError);
    return NextResponse.json({ ok: true, status: 'backend_error' });
  }
  if (!activeLink) {
    return NextResponse.json({ ok: true, status: 'unavailable' });
  }

  const canAdminister = await canAdministerPlannerPermissions(eventId, user.id, authClient);
  if (!canAdminister) {
    return NextResponse.json({ error: 'permission_admin_denied' }, { status: 403 });
  }

  const { data: team, error: teamError } = await portalAdmin
    .from('event_members')
    .select('user_id,role,planner_permissions_configured_at,profiles!event_members_user_id_fkey(email,full_name,avatar_url,planner_profile_id)')
    .eq('event_id', eventId)
    .order('created_at', { ascending: true });
  if (teamError) {
    console.error('planner-permissions (list): team lookup failed', teamError);
    return NextResponse.json({ ok: true, status: 'backend_error' });
  }

  const rows = ((team ?? []) as unknown as TeamRow[]).map((r) => {
    const profile = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
    return { r, profile: profile ?? null };
  });
  try {
    const states = await readPermissionStates(
      activeLink.planner_event_id as number,
      rows.map(({ r, profile }) => ({
        userId: r.user_id,
        plannerProfileId: profile?.planner_profile_id ?? null,
        role: r.role,
        hasBeenConfigured: !!r.planner_permissions_configured_at,
      }))
    );
    return NextResponse.json({
      ok: true,
      members: rows.map(({ r, profile }) => ({
        userId: r.user_id,
        role: r.role,
        fullName: profile?.full_name ?? null,
        email: profile?.email ?? null,
        avatarUrl: profile?.avatar_url ?? null,
        state: states.get(r.user_id),
      })),
    });
  } catch (err) {
    console.error('planner-permissions (list): GET failed', err);
    return NextResponse.json({ ok: true, status: 'backend_error' });
  }
}
