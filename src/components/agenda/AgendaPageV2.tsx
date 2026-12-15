'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useLatestRequest } from '@/lib/useLatestRequest';
import { useAuth } from '@/contexts/AuthContext';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { Avatar } from '@/components/portal/Avatar';
import { RowActionsMenu } from '@/components/portal/RowActionsMenu';
import { CsvImportModal } from '@/components/portal/CsvImportModal';
import { BreakoutAssignmentsModal } from '@/components/portal/BreakoutAssignmentsModal';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { StatusBadge } from '@/components/data/StatusBadge';
import { useRecordParam } from '@/components/data/useRecordParam';
import { RightPanel } from '@/components/shell/RightPanel';
import { focusLatestModal } from '@/components/shell/focusTrap';
import { SessionInspector } from '@/components/entities/SessionInspector';
import { BREAKOUT_MODE_LABELS } from '@/lib/breakoutRooms';
import {
  AGENDA_CSV_COLUMNS,
  AGENDA_CSV_SAMPLES,
  BLOCK_COLOR,
  BLOCK_TYPES,
  BLOCK_TYPE_LABELS,
  NO_AGENDA_FILTERS,
  applyAgendaFilters,
  byStartTime,
  conflictText,
  dateKeyOf,
  dayGroups,
  effectiveDay,
  findConflicts,
  formatDateLabel,
  formatTimeOnly,
  getEventDates,
  importAgendaAll,
  isAgendaFiltered,
  listAgenda,
  loadAgendaRights,
  matchesSessionSearch,
  parseAgendaCsvRow,
  refineAgendaCsv,
  roomCounts,
  roomsBySession,
  sessionAccent,
  sessionSortValue,
  sessionSpeakerIds,
  toConflictInput,
  type AgendaCsvRow,
  type AgendaData,
  type AgendaFilters,
  type AgendaRights,
  type AgendaSession,
  type Conflict,
  type EventDates,
} from '@/lib/agenda';
import { ExportButton } from '@/components/data/ExportButton';
import { sessionsTable } from '@/lib/export/lists';
import { useEvent } from '@/contexts/EventContext';
import { useCopilotImport } from '@/lib/copilotImport';

/*
 * Feature 033 — Agenda in the Studio 2.0 layout: day chips (plus All days), a
 * session table (search, filters, sort, conflict warnings) and the session
 * inspector beside it. The open session is in the address (`?session=<id>|new`).
 * Breakout rooms keep today's editor and rules; the people dialog is unchanged.
 */

const PARAM = 'session';
const ALL = 'all';

const EMPTY_DATA: AgendaData = {
  sessions: [],
  speakers: [],
  roomRows: [],
  itemRows: [],
  assignments: [],
  attendeeIds: new Set(),
  errors: { sessions: false, speakers: false, rooms: false, assignments: false },
};

export function AgendaPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const { isGlobalAdmin, loading: authLoading } = useAuth();
  const startRequest = useLatestRequest();
  const record = useRecordParam(PARAM);

  const [data, setData] = useState<AgendaData>(EMPTY_DATA);
  const { currentEvent } = useEvent();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [eventDates, setEventDates] = useState<EventDates | null>(null);
  const [rights, setRights] = useState<AgendaRights | null>(null);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<AgendaFilters>(NO_AGENDA_FILTERS);
  const [day, setDay] = useState<string | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [peopleSession, setPeopleSessionState] = useState<AgendaSession | null>(null);
  const setPeopleSession = (s: AgendaSession | null) => {
    setPeopleSessionState(s);
    if (s) focusLatestModal();
  };
  const loadedOnce = useRef(false);

  // ── Data ─────────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    const signal = startRequest();
    const r = await listAgenda(supabase, eventId, signal);
    if (signal.aborted) return;
    if (r.errors.sessions) {
      // First load: the error state with a retry. Later refreshes keep the list shown.
      if (loadedOnce.current) toast.error('We couldn’t refresh the agenda. Try again.');
      else setStatus('error');
      return;
    }
    loadedOnce.current = true;
    if (r.errors.rooms) toast.error('Failed to load breakout rooms');
    if (r.errors.assignments)
      toast.error('We couldn’t load who is in each room, so room headcounts may be wrong. Refresh to try again.');
    if (r.errors.speakers) toast.error('Failed to load speakers');
    setData(r);
    setStatus('ready');
  }, [eventId, startRequest]);

  useEffect(() => {
    if (!eventId) return;
    void load();
    getEventDates(supabase, eventId).then(setEventDates);
  }, [eventId, load]);

  // Who can do what (today's rule; fails closed).
  useEffect(() => {
    if (!eventId || authLoading) return;
    let cancelled = false;
    setRights(null);
    loadAgendaRights(supabase, eventId, isGlobalAdmin).then((r) => {
      if (cancelled) return;
      if (!r) {
        toast.error('We couldn’t check your permissions, so the agenda is read-only. Refresh to try again.');
        setRights({ canEditSessions: false, canManageBreakouts: false });
        return;
      }
      setRights(r);
    });
    return () => {
      cancelled = true;
    };
  }, [eventId, isGlobalAdmin, authLoading]);
  const canEdit = rights?.canEditSessions === true;
  const canManageBreakouts = rights?.canManageBreakouts === true;
  // 067c: rows handed over by the Copilot's "Where this goes" (Review) open this page's import window.
  const copilotImport = useCopilotImport(eventId, 'sessions');
  useEffect(() => {
    if ((copilotImport.handOff) && canEdit) setCsvOpen(true);
  }, [copilotImport.handOff, canEdit]);

  // ── Derived ──────────────────────────────────────────────────────────────
  const sessions = useMemo(() => [...data.sessions].sort(byStartTime), [data.sessions]);
  const speakerById = useMemo(() => new Map(data.speakers.map((s) => [s.id, s])), [data.speakers]);
  const roomsMap = useMemo(() => roomsBySession(data.roomRows), [data.roomRows]);
  const { headcountByRoom, assignedTotalByRoom } = useMemo(
    () => roomCounts(data.assignments, data.attendeeIds),
    [data.assignments, data.attendeeIds]
  );
  const conflicts = useMemo(
    () => findConflicts(sessions.map(toConflictInput), eventDates),
    [sessions, eventDates]
  );
  const titleOf = useCallback((id: string) => sessions.find((s) => s.id === id)?.title ?? 'another session', [sessions]);
  const speakerName = useCallback((id: string) => speakerById.get(id)?.full_name || 'A speaker', [speakerById]);
  const isBreakout = useCallback((s: AgendaSession) => (roomsMap.get(s.id)?.length ?? 0) > 0, [roomsMap]);

  const searched = useMemo(
    () =>
      applyAgendaFilters(
        sessions.filter((s) => matchesSessionSearch(s, search, (id) => speakerById.get(id)?.full_name, sessionSpeakerIds(s))),
        filters,
        isBreakout,
        (s) => conflicts.has(s.id)
      ),
    [sessions, search, speakerById, filters, isBreakout, conflicts]
  );
  const groups = useMemo(() => dayGroups(searched), [searched]);
  const allDayCount = useMemo(() => new Set(sessions.map((s) => dateKeyOf(s.starts_at))).size, [sessions]);
  const shownDay = day === ALL ? ALL : effectiveDay(day, groups);
  const shown = shownDay === ALL || !shownDay ? searched : searched.filter((s) => dateKeyOf(s.starts_at) === shownDay);
  const filtered = isAgendaFiltered(search, filters);
  const resetFilters = () => {
    setSearch('');
    setFilters(NO_AGENDA_FILTERS);
  };

  // ── The open session ─────────────────────────────────────────────────────
  const openId = record.openId;
  const openSession = openId && openId !== 'new' ? (sessions.find((s) => s.id === openId) ?? null) : null;
  const inspectorOpen = openId === 'new' || !!openSession;

  // Show the open session's day (a deep link, or a session opened under All days stays put).
  useEffect(() => {
    if (openSession && day !== ALL) setDay(dateKeyOf(openSession.starts_at));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSession?.id]);

  // An address for a session that isn't on this event.
  useEffect(() => {
    if (status !== 'ready' || !openId || openId === 'new') return;
    if (!sessions.some((s) => s.id === openId)) {
      toast.error('That session couldn’t be found.');
      record.clearUnknown();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, openId, sessions]);

  // ── Columns ──────────────────────────────────────────────────────────────
  const conflictBadge = (list: Conflict[] | undefined) =>
    list && list.length > 0 ? (
      <StatusBadge.Warning title={list.map((c) => conflictText(c, titleOf, speakerName)).join('\n')}>
        {list.length} conflict{list.length === 1 ? '' : 's'}
        <span className="sr-only">: {list.map((c) => conflictText(c, titleOf, speakerName)).join('. ')}</span>
      </StatusBadge.Warning>
    ) : null;

  const typeBadges = (s: AgendaSession) => {
    const rooms = roomsMap.get(s.id) ?? [];
    return (
      <span className="flex flex-wrap items-center gap-1.5 mt-0.5">
        {s.block_type && (
          <span
            className={`inline-block text-[10px] font-bold uppercase tracking-wider px-1.5 py-px rounded ${
              BLOCK_COLOR[s.block_type] ?? 'bg-surface-container-low text-on-surface-variant'
            }`}
          >
            {BLOCK_TYPE_LABELS[s.block_type] ?? s.block_type}
          </span>
        )}
        {rooms.length > 0 && (
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase tracking-wider px-1.5 py-px rounded bg-tertiary-fixed text-on-tertiary-fixed-variant">
            <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
              meeting_room
            </span>{' '}
            Breakout · {rooms.length} room{rooms.length !== 1 ? 's' : ''}
          </span>
        )}
        {rooms.length > 0 && (
          <span className="text-[11px] text-on-surface-variant">{BREAKOUT_MODE_LABELS[s.breakout_mode]?.label}</span>
        )}
      </span>
    );
  };

  const timeText = (s: AgendaSession) => `${formatTimeOnly(s.starts_at)}–${formatTimeOnly(s.ends_at)}`;

  const columns: DataTableColumn<AgendaSession>[] = [
    {
      id: 'time',
      header: 'Time',
      sortValue: (s) => sessionSortValue(s, 'time'),
      className: 'w-[128px] whitespace-nowrap',
      cell: (s) => (
        <span className="flex items-stretch gap-2">
          <span className="w-[3px] rounded-full flex-shrink-0" style={{ backgroundColor: sessionAccent(s) }} aria-hidden="true" />
          <span>
            {shownDay === ALL && <span className="block text-xs text-on-surface-variant">{formatDateLabel(s.starts_at)}</span>}
            <span className="font-semibold text-on-surface tabular-nums">{timeText(s)}</span>
          </span>
        </span>
      ),
    },
    {
      id: 'title',
      header: 'Session',
      sortValue: (s) => sessionSortValue(s, 'title'),
      cell: (s) => (
        <span className="block min-w-0">
          <span className="block font-medium text-on-surface truncate">{s.title}</span>
          {typeBadges(s)}
        </span>
      ),
    },
    {
      id: 'location',
      header: 'Location',
      sortValue: (s) => sessionSortValue(s, 'location'),
      className: 'w-[18%]',
      cell: (s) => {
        const n = roomsMap.get(s.id)?.length ?? 0;
        return (
          <span className="text-on-surface-variant truncate block">
            {s.location || (n > 0 ? `${n} room${n !== 1 ? 's' : ''}` : '—')}
          </span>
        );
      },
    },
    {
      id: 'type',
      header: 'Type',
      priority: 'secondary',
      sortValue: (s) => sessionSortValue(s, 'type'),
      className: 'w-[96px]',
      cell: (s) => <span className="text-on-surface-variant">{s.block_type ? (BLOCK_TYPE_LABELS[s.block_type] ?? s.block_type) : '—'}</span>,
    },
    {
      id: 'speakers',
      header: 'Speakers',
      priority: 'secondary',
      className: 'w-[20%]',
      cell: (s) => {
        const ids = sessionSpeakerIds(s);
        const lead = ids[0] ? speakerById.get(ids[0]) : undefined;
        return lead ? (
          <span className="flex items-center gap-2 min-w-0">
            <Avatar name={lead.full_name} email={lead.email} size={22} />
            <span className="truncate text-on-surface">{lead.full_name}</span>
            {ids.length > 1 && <span className="text-xs text-on-surface-variant flex-shrink-0">+{ids.length - 1}</span>}
          </span>
        ) : (
          <span className="text-on-surface-variant/60">No speaker</span>
        );
      },
    },
    {
      id: 'conflicts',
      header: 'Conflicts',
      className: 'w-[128px]',
      cell: (s) => conflictBadge(conflicts.get(s.id)) ?? <span className="sr-only">None</span>,
    },
    {
      id: 'actions',
      header: 'Actions',
      hideHeader: true,
      className: 'w-[48px]',
      cell: (s) =>
        canManageBreakouts && isBreakout(s) ? (
          <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <RowActionsMenu
              label={`Actions for ${s.title}`}
              actions={[
                { label: 'Manage people', icon: 'group', onSelect: () => setPeopleSession(s) },
                { label: canEdit ? 'Edit' : 'View', icon: canEdit ? 'edit' : 'visibility', onSelect: () => void record.open(s.id) },
              ]}
            />
          </span>
        ) : null,
    },
  ];

  // ── Import ───────────────────────────────────────────────────────────────
  const importAll = (rows: AgendaCsvRow[]) => importAgendaAll(supabase, eventId, rows, sessions);

  const addButton = (
    <button type="button" onClick={() => void record.open('new')} className="btn-primary">
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        add
      </span>{' '}
      Add session
    </button>
  );
  const importButton = (
    <button type="button" onClick={() => setCsvOpen(true)} className="btn-secondary">
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        upload_file
      </span>{' '}
      Import spreadsheet
    </button>
  );

  const conflictCount = conflicts.size;
  // Feature 048c: what the export needs besides the sessions.
  const speakerNames = new Map(data.speakers.map((sp) => [sp.id, sp.full_name ?? '']));
  const roomSessionIds = new Set(data.roomRows.map((r) => r.session_id));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <SectionHeader
          sectionKey="agenda"
          desc={
            sessions.length === 0
              ? undefined
              : `${sessions.length} session${sessions.length !== 1 ? 's' : ''} across ${allDayCount} day${allDayCount !== 1 ? 's' : ''}${
                  conflictCount > 0 ? ` · ${conflictCount} with a conflict` : ''
                }`
          }
        />
        {rights === null ? (
          <div className="h-control w-56 rounded-ui-md bg-surface-container-low animate-pulse" aria-hidden="true" />
        ) : (
          <div className="flex flex-wrap gap-2 w-full sm:w-auto sm:flex-shrink-0">
            {/* Feature 048c: read-only export, also for people who can't edit. */}
            <ExportButton
              list="Agenda"
              eventName={currentEvent?.name}
              count={sessions.length}
              getTable={() => sessionsTable(data.sessions, speakerNames, roomSessionIds)}
              shown={{ count: shown.length, getTable: () => sessionsTable(shown, speakerNames, roomSessionIds) }}
              disabled={status !== 'ready' || sessions.length === 0}
            />
            {canEdit && importButton}
            {canEdit && addButton}
          </div>
        )}
      </div>

      {status === 'loading' ? (
        <DataTable.Loading />
      ) : status === 'error' ? (
        <DataTable.Error
          title="We couldn’t load the agenda."
          onRetry={() => {
            setStatus('loading');
            void load();
          }}
        />
      ) : sessions.length === 0 ? (
        <DataTable.Empty icon="calendar_month" title="No sessions yet">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
            {canEdit
              ? 'Build the programme attendees see in the app’s Agenda. Add sessions one by one, or bring in your whole schedule from a spreadsheet.'
              : 'The programme attendees see in the app’s Agenda will appear here.'}
          </p>
          {canEdit && (
            <div className="flex flex-wrap justify-center gap-2 mt-4">
              {addButton}
              {importButton}
            </div>
          )}
        </DataTable.Empty>
      ) : (
        <>
          <div role="tablist" aria-label="Agenda days" className="flex gap-1.5 overflow-x-auto custom-scrollbar pb-1 mb-3">
            {[{ key: ALL, label: 'All days', count: searched.length }, ...groups].map((d) => {
              const active = d.key === shownDay;
              return (
                <button
                  key={d.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDay(d.key)}
                  className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3 h-control rounded-full text-sm font-medium whitespace-nowrap border transition ${
                    active
                      ? 'bg-primary/10 text-primary border-primary/30'
                      : 'text-on-surface-variant border-outline-variant bg-surface-container-lowest hover:border-primary/30 hover:text-on-surface'
                  }`}
                >
                  {d.label}
                  <span
                    className={`text-[11px] font-bold px-1.5 rounded-full ${
                      active ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-on-surface-variant'
                    }`}
                  >
                    {d.count}
                  </span>
                </button>
              );
            })}
          </div>
          <DataTable.Root
            data={shown}
            columns={columns}
            getRowId={(s) => s.id}
            onOpenRow={(s) => void record.open(s.id)}
            selectedRowId={openSession?.id ?? null}
            label="Agenda sessions"
            rowLabel={(s) => `${s.title}, ${formatDateLabel(s.starts_at)} ${timeText(s)}`}
            renderListItem={(s) => (
              <span className="flex items-start gap-3 min-w-0">
                <span className="w-[3px] self-stretch rounded-full flex-shrink-0" style={{ backgroundColor: sessionAccent(s) }} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-on-surface tabular-nums">
                    {shownDay === ALL ? `${formatDateLabel(s.starts_at)} · ` : ''}
                    {timeText(s)}
                  </span>
                  <span className="block font-medium text-sm text-on-surface truncate">{s.title}</span>
                  <span className="block text-xs text-on-surface-variant truncate">
                    {s.location || ((roomsMap.get(s.id)?.length ?? 0) > 0 ? `${roomsMap.get(s.id)!.length} rooms` : '—')}
                  </span>
                  {conflicts.has(s.id) && <span className="block mt-1">{conflictBadge(conflicts.get(s.id))}</span>}
                </span>
              </span>
            )}
          >
            <DataTable.Toolbar>
              <DataTable.Search value={search} onChange={setSearch} placeholder="Search title, location, speaker…" label="Search sessions" />
              <DataTable.Filter
                label="Type"
                allLabel="All types"
                value={filters.type ?? ''}
                onChange={(v) => setFilters((f) => ({ ...f, type: v || null }))}
                options={BLOCK_TYPES.map((t) => ({ value: t, label: BLOCK_TYPE_LABELS[t] }))}
              />
              <DataTable.Filter
                label="Format"
                allLabel="All formats"
                value={filters.format ?? ''}
                onChange={(v) => setFilters((f) => ({ ...f, format: (v || null) as AgendaFilters['format'] }))}
                options={[
                  { value: 'regular', label: 'Regular' },
                  { value: 'breakout', label: 'Breakout' },
                ]}
              />
              <label className="flex items-center gap-2 h-control px-2 text-sm text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={filters.conflictsOnly}
                  onChange={(e) => setFilters((f) => ({ ...f, conflictsOnly: e.target.checked }))}
                />
                Has a conflict
              </label>
              <DataTable.Reset active={filtered} onReset={resetFilters}>
                Reset filters
              </DataTable.Reset>
            </DataTable.Toolbar>
            {shown.length === 0 ? (
              <DataTable.Empty icon="search" title="No sessions match">
                <button type="button" onClick={resetFilters} className="btn-secondary mt-4">
                  Reset filters
                </button>
              </DataTable.Empty>
            ) : (
              <DataTable.Body />
            )}
          </DataTable.Root>
        </>
      )}

      <RightPanel.Portal
        open={inspectorOpen && rights !== null}
        title={openId === 'new' ? 'New session' : canEdit ? 'Session' : 'Session (view only)'}
        onClose={() => void record.close()}
      >
        {inspectorOpen && rights !== null && (
          <SessionInspector
            key={openId ?? 'none'}
            eventId={eventId}
            session={openSession}
            sessions={sessions}
            speakers={data.speakers}
            roomRows={data.roomRows}
            itemRows={data.itemRows}
            headcounts={headcountByRoom}
            assignedTotal={assignedTotalByRoom}
            eventDates={eventDates}
            canEdit={canEdit}
            canManageBreakouts={canManageBreakouts}
            onCancel={() => void record.close()}
            onManagePeople={(s) => setPeopleSession(s)}
            onSaved={async (savedId, wasNew, stayNew) => {
              await load();
              // Show the new session (now saved) in place of "new"; Save & add another stays on "new".
              if (wasNew && !stayNew) record.replaceWith(savedId);
            }}
            onDeleted={() => {
              // Close first, in the same update as removing the row, so the
              // "couldn't be found" check never sees the deleted id.
              const deletedId = openId;
              record.leave();
              setData((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== deletedId) }));
              void load();
            }}
          />
        )}
      </RightPanel.Portal>

      <BreakoutAssignmentsModal
        open={peopleSession !== null}
        onClose={() => setPeopleSession(null)}
        onChanged={() => void load()}
        eventId={eventId}
        session={peopleSession}
      />

      <CsvImportModal<AgendaCsvRow>
        open={csvOpen}
        copilotRows={copilotImport.handOff}
        onClose={() => {
          setCsvOpen(false);
          copilotImport.cancel();
        }}
        onImported={() => {
          copilotImport.done();
          void load();
        }}
        title="Import agenda sessions"
        templateFilename="agenda-template.csv"
        columns={AGENDA_CSV_COLUMNS}
        sampleRows={AGENDA_CSV_SAMPLES}
        parseRow={(raw, rowIndex) => parseAgendaCsvRow(raw, rowIndex, data.speakers)}
        refineResults={refineAgendaCsv}
        importRow={async () => ({ error: 'Sessions are imported together.' })}
        importAll={importAll}
        copilotDraft={{ kind: 'agenda', eventId }}
      />
    </div>
  );
}
