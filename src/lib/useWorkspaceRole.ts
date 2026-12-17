'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getUserEventRole, getUserOrgRole } from '@/lib/portalAuth';
import { supabase } from '@/lib/supabaseClient';
import { isOrgAdminRole, roleLabel } from '@/lib/workspaceContext';

/*
 * Feature 030 — the user's role label for the context strip (research R4).
 * Stawi admins need no read. Otherwise: the user's own organisation role (one
 * read per organisation, cached in memory for the session) and their event
 * role (one read per event, cached). The user id comes from `useAuth`, so no
 * extra Auth request is made. Display only: never used for access.
 */

const orgRoleCache = new Map<string, Promise<string | null>>();
const eventRoleCache = new Map<string, Promise<string | null>>();

function cached(
  cache: Map<string, Promise<string | null>>,
  key: string,
  load: () => Promise<string | null>
) {
  let p = cache.get(key);
  if (!p) {
    p = load();
    cache.set(key, p);
  }
  return p;
}

export function useWorkspaceRole(
  organizationId: string | null | undefined,
  eventId: string | null | undefined
) {
  const { isGlobalAdmin, user } = useAuth();
  const userId = user?.id ?? null;
  const [roles, setRoles] = useState<{
    key: string;
    orgRole: string | null;
    eventRole: string | null;
  } | null>(null);
  const key = `${userId}:${organizationId ?? ''}:${eventId ?? ''}`;

  useEffect(() => {
    if (isGlobalAdmin || !userId || !organizationId) return;
    let cancelled = false;
    Promise.all([
      cached(orgRoleCache, `${userId}:${organizationId}`, () =>
        getUserOrgRole(organizationId, userId)
      ),
      eventId
        ? cached(eventRoleCache, `${userId}:${eventId}`, () => getUserEventRole(eventId, userId))
        : Promise.resolve(null),
    ]).then(([orgRole, eventRole]) => {
      if (!cancelled) setRoles({ key, orgRole, eventRole });
    });
    return () => {
      cancelled = true;
    };
  }, [isGlobalAdmin, userId, organizationId, eventId, key]);

  if (isGlobalAdmin)
    return {
      label: roleLabel({ isGlobalAdmin: true, orgRole: null, eventRole: null }),
      loading: false,
    };
  if (!roles || roles.key !== key) return { label: null, loading: true };
  return {
    label: roleLabel({ isGlobalAdmin: false, orgRole: roles.orgRole, eventRole: roles.eventRole }),
    loading: false,
  };
}

/**
 * Feature 072 — whether to SHOW org-admin-only things (Activity, Library Delete) for the
 * current organisation. Platform admins: yes, straight away. Others: their organisation role,
 * from the same session cache as `useWorkspaceRole` (no extra request after the first). Display
 * only: the database rules decide what anyone can actually read or change, and a role change
 * shows here after a reload.
 */
export function useOrgAdmin(organizationId: string | null | undefined): { isOrgAdmin: boolean; loading: boolean } {
  const { isGlobalAdmin, user } = useAuth();
  const userId = user?.id ?? null;
  const key = `${userId}:${organizationId ?? ''}`;
  const [resolved, setResolved] = useState<{ key: string; isOrgAdmin: boolean } | null>(null);

  useEffect(() => {
    if (isGlobalAdmin || !userId || !organizationId) return;
    let cancelled = false;
    cached(orgRoleCache, `${userId}:${organizationId}`, () => getUserOrgRole(organizationId, userId)).then((role) => {
      if (!cancelled) setResolved({ key, isOrgAdmin: isOrgAdminRole(role) });
    });
    return () => {
      cancelled = true;
    };
  }, [isGlobalAdmin, userId, organizationId, key]);

  if (isGlobalAdmin) return { isOrgAdmin: true, loading: false };
  if (!userId || !organizationId) return { isOrgAdmin: false, loading: false };
  if (!resolved || resolved.key !== key) return { isOrgAdmin: false, loading: true };
  return { isOrgAdmin: resolved.isOrgAdmin, loading: false };
}

/**
 * Feature 072 — whether the signed-in person can use this organisation's Library: org admins and
 * organisers of one of its events (not plain members), and platform admins. Asks the database's
 * own `can_use_org_library` helper, so the page and the rules can't disagree. Not cached: it
 * changes when someone is made an event organiser. If the check itself fails, the page is shown
 * and the rules still decide what loads (a failed check never locks out an admin). Display only.
 */
export function useLibraryAccess(organizationId: string | null | undefined): { canUseLibrary: boolean; loading: boolean } {
  const { isGlobalAdmin, user } = useAuth();
  const userId = user?.id ?? null;
  const key = `${userId}:${organizationId ?? ''}`;
  const [resolved, setResolved] = useState<{ key: string; canUse: boolean } | null>(null);

  useEffect(() => {
    if (isGlobalAdmin || !userId || !organizationId) return;
    let cancelled = false;
    supabase.rpc('can_use_org_library', { org_id: organizationId }).then(({ data, error }) => {
      if (!cancelled) setResolved({ key, canUse: error ? true : data === true });
    });
    return () => {
      cancelled = true;
    };
  }, [isGlobalAdmin, userId, organizationId, key]);

  if (isGlobalAdmin) return { canUseLibrary: true, loading: false };
  if (!userId || !organizationId) return { canUseLibrary: false, loading: false };
  if (!resolved || resolved.key !== key) return { canUseLibrary: false, loading: true };
  return { canUseLibrary: resolved.canUse, loading: false };
}
