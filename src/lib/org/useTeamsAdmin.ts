'use client';

import { useState, useEffect } from 'react';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useAuth } from '@/contexts/AuthContext';
import { useTeams, type Team } from '@/lib/useTeams';
import { useConfirm } from '@/contexts/ConfirmContext';
import { supabase } from '@/lib/supabaseClient';
import toast from 'react-hot-toast';
import { friendlyError } from '@/lib/userFacingError';

/**
 * Feature 047b — the Teams page's state and actions, lifted verbatim from
 * `src/app/portal/teams/page.tsx` so the current page and the Studio 2.0 Teams tab share them.
 */
export function useTeamsAdmin() {
  const { organizationId, loading: orgLoading } = useOrganization();
  const { isGlobalAdmin } = useAuth();
  const { teams, loading, refetch } = useTeams(organizationId, orgLoading);
  const confirm = useConfirm();
  const [createOpen, setCreateOpen] = useState(false);
  const [managingTeam, setManagingTeam] = useState<Team | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // Feature 016 (Event Team Foundation Fix) — teams are now organisation-
  // owner/admin manageable, not only platform-admin manageable (the RLS fix
  // this pass added), so this page needs its own admin check to avoid
  // showing management controls that would 403 for an ordinary org member.
  const [canManageTeams, setCanManageTeams] = useState<boolean | null>(null);

  useEffect(() => {
    if (isGlobalAdmin) { setCanManageTeams(true); return; }
    if (!organizationId) return;
    let cancelled = false;
    supabase.rpc('is_organization_admin', { org_id: organizationId }).then(({ data, error }) => {
      if (!cancelled) setCanManageTeams(!error && data === true);
    });
    return () => { cancelled = true; };
  }, [organizationId, isGlobalAdmin]);

  const handleDelete = async (team: Team) => {
    const ok = await confirm({
      title: 'Delete team',
      message: `Delete "${team.name}"? This removes the team and its membership list — it does not remove anyone from events.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;

    setDeletingId(team.id);
    const { error } = await supabase.from('teams').delete().eq('id', team.id);
    setDeletingId(null);

    if (error) toast.error(friendlyError(error));
    else { toast.success(`Team "${team.name}" deleted`); refetch(); }
  };


  return {
    organizationId,
    orgLoading,
    teams,
    loading,
    refetch,
    canManageTeams,
    createOpen,
    setCreateOpen,
    managingTeam,
    setManagingTeam,
    deletingId,
    handleDelete,
  };
}

export type TeamsAdmin = ReturnType<typeof useTeamsAdmin>;
