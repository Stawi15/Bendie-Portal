'use client';

import { useMemo, useState } from 'react';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { CreateTeamModal } from '@/components/portal/CreateTeamModal';
import { TeamMembersModal } from '@/components/portal/TeamMembersModal';
import { PeopleTabsV2 } from '@/components/org/PeopleTabsV2';
import type { Team } from '@/lib/useTeams';
import type { TeamsAdmin } from '@/lib/org/useTeamsAdmin';

/*
 * Feature 047b — Teams as a tab of People (Studio 2.0; doc 17). A sortable table instead of
 * cards; same actions as today (Create team, Manage members, Delete with confirmation), same
 * modals, same read-only note for people who can't manage teams. Rows don't open anything:
 * the actions are explicit buttons, so they are also there in the phone list.
 */

const textBtn = 'h-8 px-2 rounded-ui-sm text-xs font-medium text-primary hover:bg-primary/5 disabled:opacity-50';
const dangerBtn = 'h-8 px-2 rounded-ui-sm text-xs font-medium text-error hover:bg-error/5 disabled:opacity-50';
const members = (t: Team) => `${t.memberCount} member${t.memberCount !== 1 ? 's' : ''}`;

export function TeamsPageV2({ admin }: { admin: TeamsAdmin }) {
  const { organizationId, orgLoading, teams, loading, refetch, canManageTeams, createOpen, setCreateOpen, managingTeam, setManagingTeam, deletingId, handleDelete } = admin;
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const shown = useMemo(() => (q ? teams.filter((t) => `${t.name} ${t.description ?? ''}`.toLowerCase().includes(q)) : teams), [teams, q]);

  const actions = (t: Team) =>
    canManageTeams ? (
      <span className="inline-flex gap-1">
        <button type="button" className={textBtn} onClick={() => setManagingTeam(t)}>
          Manage members<span className="sr-only"> of {t.name}</span>
        </button>
        <button type="button" className={dangerBtn} onClick={() => handleDelete(t)} disabled={deletingId === t.id}>
          Delete<span className="sr-only"> {t.name}</span>
        </button>
      </span>
    ) : null;

  const columns: DataTableColumn<Team>[] = [
    {
      id: 'name',
      header: 'Team',
      sortValue: (t) => t.name,
      cell: (t) => (
        <span className="block min-w-0">
          <span className="block font-medium text-on-surface truncate">{t.name}</span>
          {t.description && <span className="block text-xs text-on-surface-variant line-clamp-1">{t.description}</span>}
        </span>
      ),
    },
    { id: 'members', header: 'Members', sortValue: (t) => t.memberCount, className: 'w-[140px] tabular-nums', cell: (t) => members(t) },
    ...(canManageTeams ? [{ id: 'actions', header: 'Actions', hideHeader: true, className: 'w-[200px] text-right', cell: actions }] : []),
  ];

  return (
    <div>
      <PeopleTabsV2 active="teams" />
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h1 className="font-headline-md text-headline-md text-on-surface">Teams</h1>
          <p className="text-body-sm font-body-sm text-on-surface-variant mt-1">
            Reusable groups of organisation people. Add a whole team to an event from that event&apos;s people page (Add Attendees → From team).
          </p>
        </div>
        {canManageTeams && (
          <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)} disabled={!organizationId}>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            Create team
          </button>
        )}
      </div>

      {canManageTeams === false && (
        <p className="hint mb-4">You can view your organisation&apos;s teams. Creating, editing or deleting a team needs organisation owner or admin access.</p>
      )}

      {loading || orgLoading ? (
        <DataTable.Loading rows={3} />
      ) : teams.length === 0 ? (
        <DataTable.Empty icon="groups" title="No teams yet">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">Create a team to group people from this organisation, then add the whole team to an event in one step.</p>
          {canManageTeams && (
            <div className="mt-4">
              <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
                Create team
              </button>
            </div>
          )}
        </DataTable.Empty>
      ) : (
        <>
          <div className="mb-3 flex">
            <DataTable.Search value={search} onChange={setSearch} placeholder="Search teams…" label="Search teams" />
          </div>
          {shown.length === 0 ? (
            <DataTable.Empty icon="search" title="No teams match" />
          ) : (
            <DataTable.Root
              data={shown}
              columns={columns}
              getRowId={(t) => t.id}
              label="Teams"
              rowLabel={(t) => t.name}
              renderListItem={(t) => (
                <span className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-sm text-on-surface truncate">{t.name}</span>
                    <span className="block text-xs text-on-surface-variant">{members(t)}</span>
                  </span>
                  {actions(t)}
                </span>
              )}
            >
              <DataTable.Body />
            </DataTable.Root>
          )}
        </>
      )}

      {organizationId && <CreateTeamModal open={createOpen} organizationId={organizationId} onClose={() => setCreateOpen(false)} onCreated={refetch} />}
      {organizationId && managingTeam && <TeamMembersModal team={managingTeam} organizationId={organizationId} onClose={() => setManagingTeam(null)} onChanged={refetch} />}
    </div>
  );
}
