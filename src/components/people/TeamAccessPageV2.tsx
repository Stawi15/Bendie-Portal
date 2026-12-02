'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { useEvent } from '@/contexts/EventContext';
import { useLatestRequest } from '@/lib/useLatestRequest';
import { Avatar } from '@/components/portal/Avatar';
import { AddPeopleModal } from '@/components/portal/AddPeopleModal';
import { CsvImportModal } from '@/components/portal/CsvImportModal';
import { PlannerPermissionsModal } from '@/components/portal/PlannerPermissionsModal';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { EVENT_MEMBER_ROLE_LABELS } from '@/lib/portalLabels';
import { resolveEventProductContext } from '@/lib/eventTeamProvisioning';
import { EVENT_TEAM_CSV_COLUMNS, TEAM_CSV_SAMPLES, importEventTeamCsvRow, parseEventTeamCsvRow, type EventTeamCsvRow } from '@/lib/eventTeamCsv';
import { AccessBadge } from '@/components/people/AccessBadge';
import { accessSummary, loadTeamAccess, matchesTeamMember, moduleCounts, type TeamAccessResult, type TeamMember } from '@/lib/people/teamAccess';

/*
 * Feature 042 — Team & access (Studio 2.0): the event team and each person's Bendie
 * Planner access, loaded in one request. Changes go through today's editor and flows
 * (PlannerPermissionsModal, AddPeopleModal invite, team CSV import), exactly as the
 * Planner Overview panel does.
 */

const nameOf = (m: TeamMember) => m.fullName || m.email || 'Unknown person';

function Modules({ m }: { m: TeamMember }) {
  const c = moduleCounts(m.state);
  if (!m.state.isEnabled) return <span className="text-on-surface-variant">—</span>;
  return (
    <span className="text-on-surface-variant">
      {c.view} view · {c.manage} manage
    </span>
  );
}

const COLUMNS: DataTableColumn<TeamMember>[] = [
  {
    id: 'name',
    header: 'Name',
    sortValue: (m) => nameOf(m).toLowerCase(),
    className: 'w-[34%]',
    cell: (m) => (
      <span className="flex items-center gap-3 min-w-0">
        <Avatar name={m.fullName} email={m.email} avatarUrl={m.avatarUrl} size={32} />
        <span className="min-w-0">
          <span className="block font-medium text-on-surface truncate">{nameOf(m)}</span>
          {m.email && m.fullName && <span className="block text-xs text-on-surface-variant truncate">{m.email}</span>}
        </span>
      </span>
    ),
  },
  { id: 'role', header: 'Role', sortValue: (m) => EVENT_MEMBER_ROLE_LABELS[m.role] ?? m.role, cell: (m) => <span className="text-on-surface-variant">{EVENT_MEMBER_ROLE_LABELS[m.role] ?? m.role}</span> },
  { id: 'access', header: 'Planner access', sortValue: (m) => accessSummary(m.state).label, cell: (m) => <AccessBadge m={m} /> },
  { id: 'modules', header: 'Modules', priority: 'secondary', cell: (m) => <Modules m={m} /> },
];

export function TeamAccessPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const { currentEvent } = useEvent();
  const startRequest = useLatestRequest();
  const [result, setResult] = useState<TeamAccessResult | null>(null);
  const [search, setSearch] = useState('');
  const [includeAttendees, setIncludeAttendees] = useState(false);
  const [managing, setManaging] = useState<TeamMember | null>(null);
  const [addContext, setAddContext] = useState<{ mode: 'single' | 'csv'; organizationId: string; bendieAvailable: boolean } | null>(null);
  const [openingAdd, setOpeningAdd] = useState(false);

  const load = useCallback(async () => {
    const signal = startRequest();
    try {
      const r = await loadTeamAccess(eventId, signal);
      if (!signal.aborted) setResult((prev) => (r.kind === 'error' && prev?.kind === 'ok' ? prev : r));
    } catch {
      /* superseded */
    }
  }, [eventId, startRequest]);
  useEffect(() => {
    if (eventId) void load();
  }, [eventId, load]);

  const members = useMemo(() => (result?.kind === 'ok' ? result.members : []), [result]);
  const shown = useMemo(() => members.filter((m) => matchesTeamMember(m, search, includeAttendees)), [members, search, includeAttendees]);
  const attendeeCount = members.filter((m) => m.role === 'attendee').length;
  const onCount = members.filter((m) => m.state.isEnabled).length;
  const existingMemberIds = useMemo(() => new Set(members.map((m) => m.userId)), [members]);
  const eventName = currentEvent?.id === eventId ? currentEvent.name : 'this event';

  // Same as the Planner Overview panel: the add flows need the event's organisation and products.
  async function openAdd(mode: 'single' | 'csv') {
    setOpeningAdd(true);
    const context = await resolveEventProductContext(eventId);
    setOpeningAdd(false);
    if (!context) return void toast.error('Couldn’t load this event — refresh and try again.');
    setAddContext({ mode, organizationId: context.organizationId, bendieAvailable: context.bendieAvailable });
  }
  const addButtons = (
    <div className="flex flex-wrap gap-2">
      <button type="button" className="btn-secondary" onClick={() => void openAdd('csv')} disabled={openingAdd}>
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          upload_file
        </span>
        Import spreadsheet
      </button>
      <button type="button" className="btn-primary" onClick={() => void openAdd('single')} disabled={openingAdd}>
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          person_add
        </span>
        {openingAdd ? 'Opening…' : 'Add team member'}
      </button>
    </div>
  );

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
      <div className="flex items-start gap-4 min-w-0">
        <span className="w-10 h-10 rounded-ui-md bg-product-planner-bg text-product-planner-fg flex items-center justify-center flex-shrink-0" aria-hidden="true">
          <span className="material-symbols-outlined text-[22px]">admin_panel_settings</span>
        </span>
        <div className="min-w-0">
          <h1 className="font-headline-md text-headline-md text-on-surface">Team & access</h1>
          <p className="text-body-sm font-body-sm text-on-surface-variant mt-1 max-w-2xl">
            {result?.kind === 'ok'
              ? `${members.length - attendeeCount} team member${members.length - attendeeCount === 1 ? '' : 's'} · ${onCount} with Bendie Planner access`
              : 'Who works inside Bendie Planner for this event, and what each person can view or manage. Separate from Participants and attendees.'}
          </p>
        </div>
      </div>
      {result?.kind === 'ok' && members.length > 0 && addButtons}
    </div>
  );

  return (
    <div>
      {header}
      {result === null ? (
        <DataTable.Loading />
      ) : result.kind === 'error' ? (
        <DataTable.Error title="We couldn’t load the team’s access." onRetry={() => { setResult(null); void load(); }} />
      ) : result.kind === 'denied' ? (
        <DataTable.Empty icon="lock" title="You can’t change Planner access">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
            Granting or changing Planner access requires organisation admin authority — ask your organisation owner or admin if you need a change.
          </p>
        </DataTable.Empty>
      ) : result.kind === 'unavailable' ? (
        <DataTable.Empty icon="hourglass_empty" title="Bendie Planner isn’t ready for this event">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">Team access can be managed once the event’s Bendie Planner copy is set up (see Planner Overview).</p>
        </DataTable.Empty>
      ) : members.length === 0 ? (
        <DataTable.Empty icon="group_add" title="No one is on this event’s team yet">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
            Add team members by email, one at a time or from a spreadsheet. They get an account if they don’t have one, join your organisation, and get Planner access in one step.
          </p>
          <div className="flex justify-center mt-4">{addButtons}</div>
        </DataTable.Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 mb-3">
            <div className="w-full sm:w-72">
              <label htmlFor="team-search" className="sr-only">
                Search the event team
              </label>
              <input id="team-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email…" className="input" />
            </div>
            {attendeeCount > 0 && (
              <label className="flex items-center gap-2 h-control text-sm text-on-surface cursor-pointer">
                <input type="checkbox" className="h-4 w-4 accent-primary" checked={includeAttendees} onChange={(e) => setIncludeAttendees(e.target.checked)} />
                Include attendees ({attendeeCount})
              </label>
            )}
          </div>
          {shown.length === 0 ? (
            <DataTable.Empty icon="search" title={search ? 'No one matches' : 'No team members besides attendees'}>
              {!search && <p className="text-sm text-on-surface-variant mt-1">Tick “Include attendees” to give one of them Planner access.</p>}
            </DataTable.Empty>
          ) : (
            <DataTable.Root
              data={shown}
              columns={COLUMNS}
              getRowId={(m) => m.userId}
              onOpenRow={(m) => setManaging(m)}
              selectedRowId={managing?.userId ?? null}
              label="Event team"
              rowLabel={(m) => `Manage Planner access for ${nameOf(m)}`}
              renderListItem={(m) => (
                <span className="flex items-center gap-3 min-w-0">
                  <Avatar name={m.fullName} email={m.email} avatarUrl={m.avatarUrl} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-sm text-on-surface truncate">{nameOf(m)}</span>
                    <span className="block text-xs text-on-surface-variant truncate">
                      {EVENT_MEMBER_ROLE_LABELS[m.role] ?? m.role} · {accessSummary(m.state).label}
                    </span>
                  </span>
                </span>
              )}
            >
              <DataTable.Body />
            </DataTable.Root>
          )}
        </>
      )}

      {managing && (
        <PlannerPermissionsModal
          open
          eventId={eventId}
          userId={managing.userId}
          displayName={nameOf(managing)}
          onClose={() => {
            setManaging(null);
            void load(); // show what was saved
          }}
        />
      )}
      {addContext?.mode === 'csv' && (
        <CsvImportModal<EventTeamCsvRow>
          open
          onClose={() => setAddContext(null)}
          onImported={() => void load()}
          title="Import Team Members"
          templateFilename="planner-team-template.csv"
          columns={EVENT_TEAM_CSV_COLUMNS}
          sampleRows={TEAM_CSV_SAMPLES}
          parseRow={(raw, rowIndex) => parseEventTeamCsvRow(raw, rowIndex, { defaultRole: 'staff', defaultPlannerAccess: 'viewer' })}
          importRow={(row) => importEventTeamCsvRow(row, { eventId, eventName, organizationId: addContext.organizationId, bendieAvailable: addContext.bendieAvailable })}
        />
      )}
      {addContext?.mode === 'single' && (
        <AddPeopleModal
          open
          mode="invite"
          title="Add Team Member"
          initialConfig={{ eventRole: 'staff', grantBendie: false, plannerAccess: 'viewer' }}
          eventId={eventId}
          eventName={eventName}
          organizationId={addContext.organizationId}
          existingEventMemberIds={existingMemberIds}
          bendieAvailable={addContext.bendieAvailable}
          plannerAvailable
          canAdministerPlanner
          onClose={() => setAddContext(null)}
          onDone={() => void load()}
        />
      )}
    </div>
  );
}
