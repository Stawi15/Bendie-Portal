import type { SupabaseClient } from '@supabase/supabase-js';
import type { PlannerPermissionState } from '@/lib/plannerPermissions';

/**
 * Feature 042 — Team & access (pure + one loader). The list route returns the same
 * per-person state as the Planner access editor; this turns it into the short labels
 * the table and Everyone show.
 */

export type TeamMember = {
  userId: string;
  role: string;
  fullName: string | null;
  email: string | null;
  avatarUrl: string | null;
  state: PlannerPermissionState;
};

export type TeamAccessResult =
  | { kind: 'ok'; members: TeamMember[] }
  | { kind: 'denied' } // can't administer Planner access (403)
  | { kind: 'unavailable' } // no Planner on the event, or still being set up
  | { kind: 'error' };

export async function loadTeamAccess(eventId: string, signal?: AbortSignal): Promise<TeamAccessResult> {
  try {
    const res = await fetch(`/api/events/${eventId}/planner-permissions`, { signal, cache: 'no-store' });
    if (res.status === 403) {
      const body = await res.json().catch(() => ({}));
      return body?.error === 'product_unavailable' ? { kind: 'unavailable' } : { kind: 'denied' };
    }
    if (!res.ok) return { kind: 'error' };
    const data = await res.json();
    if (data.status === 'backend_error') return { kind: 'error' };
    if (data.status) return { kind: 'unavailable' };
    return { kind: 'ok', members: (data.members ?? []) as TeamMember[] };
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    return { kind: 'error' };
  }
}

export const PRESET_LABEL: Record<PlannerPermissionState['preset'], string> = { viewer: 'Viewer', manager: 'Manager', custom: 'Custom' };

/**
 * Display gate only (042 review #2): may this person see Planner access at all? Today's
 * rule (`canAdministerPlannerPermissions`): a Stawi admin, or an owner/admin of the event's
 * organisation. The list route re-checks everything; this just avoids asking it in vain.
 */
export async function mayAdministerPlanner(client: SupabaseClient, eventId: string, userId: string | null, isGlobalAdmin: boolean): Promise<boolean> {
  if (isGlobalAdmin) return true;
  if (!userId) return false;
  const { data: event } = await client.from('events').select('organization_id').eq('id', eventId).maybeSingle();
  if (!event) return false;
  const { data: member } = await client.from('organization_members').select('role').eq('organization_id', event.organization_id).eq('user_id', userId).maybeSingle();
  return member?.role === 'owner' || member?.role === 'admin';
}

export type AccessSummary = { tone: 'on' | 'off' | 'not_set'; label: string };

/** On · preset / Off / Not set up yet (never configured: the editor would start from role defaults). */
export function accessSummary(state: PlannerPermissionState): AccessSummary {
  if (state.isEnabled) return { tone: 'on', label: `On · ${PRESET_LABEL[state.preset] ?? state.preset}` };
  if (!state.hasBeenConfigured) return { tone: 'not_set', label: 'Not set up yet' };
  return { tone: 'off', label: 'Off' };
}

/** "3 view · 2 manage" over the modules (only when access is on). */
export function moduleCounts(state: PlannerPermissionState): { view: number; manage: number } {
  if (!state.isEnabled) return { view: 0, manage: 0 };
  return {
    view: state.modules.filter((m) => m.view).length,
    manage: state.modules.filter((m) => m.manage === true).length,
  };
}

export function matchesTeamMember(m: TeamMember, search: string, includeAttendees: boolean): boolean {
  if (!includeAttendees && m.role === 'attendee') return false;
  const q = search.trim().toLowerCase();
  return !q || `${m.fullName ?? ''} ${m.email ?? ''}`.toLowerCase().includes(q);
}
