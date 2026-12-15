'use client';

import { useCopilotSelection } from '@/lib/copilotSelection';
import { CopilotSelectionChip } from '@/components/copilot/CopilotSelectionChip';
import { useRecordsChanged } from '@/lib/ai/useRecordsChanged';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useLatestRequest } from '@/lib/useLatestRequest';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { Avatar } from '@/components/portal/Avatar';
import { CsvImportModal } from '@/components/portal/CsvImportModal';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { RightPanel } from '@/components/shell/RightPanel';
import { useRecordParam } from '@/components/data/useRecordParam';
import { SpeakerClaimBadge, SpeakerInspector } from '@/components/entities/SpeakerInspector';
import {
  NO_SPEAKER_FILTERS,
  SPEAKER_CSV_COLUMNS,
  SPEAKER_CSV_SAMPLES,
  SPEAKER_ROLE_LABELS,
  SPEAKER_ROLE_TYPES,
  applySpeakerFilters,
  importSpeakerRow,
  isSpeakerFiltered,
  listSpeakers,
  nextSpeakerDisplayOrder,
  parseSpeakerCsvRow,
  speakerGroups,
  speakerSortValue,
  type Speaker,
  type SpeakerCsvRow,
  type SpeakerFilters,
} from '@/lib/speakers';
import { ExportButton } from '@/components/data/ExportButton';
import { speakersTable } from '@/lib/export/lists';
import { useEvent } from '@/contexts/EventContext';
import { useCopilotImport } from '@/lib/copilotImport';

/*
 * Feature 031 — Speakers in the Studio 2.0 layout: a table (search, filters,
 * sort) with the speaker inspector beside it. The open speaker is in the
 * address (`?speaker=<id>|new`): Back closes it, reload and links reopen it.
 * Unsaved changes are guarded: every way of moving the open speaker goes
 * through confirmLeave(), and a guarded Back restores the address.
 */

const PARAM = 'speaker';

function TitleOrg({ s }: { s: Speaker }) {
  const text = [s.job_title, s.organization].filter(Boolean).join(' · ');
  return text ? (
    <span className="text-on-surface-variant truncate block">{text}</span>
  ) : (
    <span className="text-on-surface-variant/60">—</span>
  );
}

const COLUMNS: DataTableColumn<Speaker>[] = [
  {
    id: 'name',
    header: 'Name',
    sortValue: (s) => speakerSortValue(s, 'full_name'),
    cell: (s) => (
      <span className="flex items-center gap-3 min-w-0">
        <Avatar name={s.full_name} avatarUrl={s.avatar_url} size={32} />
        <span className="font-medium text-on-surface truncate">{s.full_name || 'Unnamed'}</span>
      </span>
    ),
    className: 'w-[34%]',
  },
  {
    id: 'organization',
    header: 'Title and organisation',
    sortValue: (s) => speakerSortValue(s, 'organization'),
    cell: (s) => <TitleOrg s={s} />,
  },
  {
    id: 'group',
    header: 'Group',
    priority: 'secondary',
    sortValue: (s) => speakerSortValue(s, 'facilitator_group'),
    cell: (s) => (
      <span className="text-on-surface-variant truncate block">{s.facilitator_group || '—'}</span>
    ),
  },
  {
    id: 'role',
    header: 'Role',
    priority: 'secondary',
    cell: (s) => (
      <span className="text-on-surface-variant">
        {SPEAKER_ROLE_LABELS[s.role_type] ?? SPEAKER_ROLE_LABELS.speaker}
      </span>
    ),
  },
  {
    id: 'claim',
    header: 'Profile',
    sortValue: (s) => speakerSortValue(s, 'claim_status'),
    cell: (s) => <SpeakerClaimBadge status={s.claim_status} />,
  },
];

export function SpeakersPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const startRequest = useLatestRequest();

  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const { currentEvent } = useEvent();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<SpeakerFilters>(NO_SPEAKER_FILTERS);
  const [csvOpen, setCsvOpen] = useState(false);
  // 067c: rows handed over by the Copilot's "Where this goes" (Review) open this page's import window.
  const copilotImport = useCopilotImport(eventId, 'speakers');
  useEffect(() => {
    if (copilotImport.handOff) setCsvOpen(true);
  }, [copilotImport.handOff]);

  // ── The open speaker, kept in step with the address (shared with Agenda) ──
  const record = useRecordParam(PARAM);
  const openId = record.openId;
  const openSpeaker = (id: string) => void record.open(id);
  const leaveInspector = record.leave;
  const closeInspector = record.close;

  // ── Data ─────────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    const signal = startRequest();
    const { data, error } = await listSpeakers(supabase, eventId, signal);
    if (signal.aborted) return;
    if (error) {
      setStatus('error');
      return;
    }
    setSpeakers(data);
    setStatus('ready');
  }, [eventId, startRequest]);

  useEffect(() => {
    if (eventId) void load();
  }, [eventId, load]);
  // 059: a Copilot proposal was approved or undone: show the saved values.
  useRecordsChanged('speakers', () => void load());

  // An address for a speaker that isn't on this event.
  useEffect(() => {
    if (status !== 'ready' || !openId || openId === 'new') return;
    if (!speakers.some((s) => s.id === openId)) {
      toast.error('That speaker couldn’t be found.');
      record.clearUnknown();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, openId, speakers]);

  // 067b: opened from the Copilot's "Show these" → only those speakers until cleared.
  const selection = useCopilotSelection(eventId, 'speakers');
  const picked = useMemo(() => (selection.ids ? speakers.filter((s) => selection.ids!.has(s.id)) : speakers), [speakers, selection.ids]);
  const shown = useMemo(
    () => applySpeakerFilters(picked, search, filters),
    [picked, search, filters]
  );
  const groups = useMemo(() => speakerGroups(speakers), [speakers]);
  const filtered = isSpeakerFiltered(search, filters);
  const resetFilters = () => {
    setSearch('');
    setFilters(NO_SPEAKER_FILTERS);
  };

  const openSpeakerRecord =
    openId && openId !== 'new' ? (speakers.find((s) => s.id === openId) ?? null) : null;
  const inspectorOpen = openId === 'new' || !!openSpeakerRecord;

  const importRow = (row: SpeakerCsvRow) =>
    importSpeakerRow(supabase, eventId, row, nextSpeakerDisplayOrder(speakers) + row.rowIndex);

  const addButton = (
    <button type="button" onClick={() => void openSpeaker('new')} className="btn-primary">
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        add
      </span>{' '}
      Add speaker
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

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <SectionHeader
          sectionKey="facilitators"
          desc={`${speakers.length} ${speakers.length === 1 ? 'speaker' : 'speakers'} for this event`}
        />
        <div className="flex flex-wrap gap-2 w-full sm:w-auto sm:flex-shrink-0">
          {/* Feature 048c: read-only export of the whole list. */}
          <ExportButton list="Speakers" eventName={currentEvent?.name} count={speakers.length} getTable={() => speakersTable(speakers)} shown={{ count: shown.length, getTable: () => speakersTable(shown) }} disabled={status !== 'ready' || speakers.length === 0} />
          {importButton}
          {addButton}
        </div>
      </div>

      {status === 'loading' ? (
        <DataTable.Loading />
      ) : status === 'error' ? (
        <DataTable.Error
          title="We couldn’t load the speakers."
          onRetry={() => {
            setStatus('loading');
            void load();
          }}
        />
      ) : speakers.length === 0 ? (
        <DataTable.Empty icon="mic" title="No speakers yet">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
            Add the people presenting at your event. They appear in the attendee app and can be
            assigned to agenda sessions.
          </p>
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            {addButton}
            {importButton}
          </div>
        </DataTable.Empty>
      ) : (
        <DataTable.Root
          data={shown}
          columns={COLUMNS}
          getRowId={(s) => s.id}
          onOpenRow={(s) => void openSpeaker(s.id)}
          selectedRowId={openSpeakerRecord?.id ?? null}
          label="Speakers"
          rowLabel={(s) => s.full_name || 'unnamed speaker'}
          renderListItem={(s) => (
            <span className="flex items-center gap-3 min-w-0">
              <Avatar name={s.full_name} avatarUrl={s.avatar_url} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-sm text-on-surface truncate">
                  {s.full_name || 'Unnamed'}
                </span>
                <span className="block text-xs">
                  <TitleOrg s={s} />
                </span>
              </span>
              <SpeakerClaimBadge status={s.claim_status} />
            </span>
          )}
        >
          <DataTable.Toolbar>
            {selection.ids && <CopilotSelectionChip count={picked.length} onClear={selection.clear} />}
            <DataTable.Search
              value={search}
              onChange={setSearch}
              placeholder="Search name, email, title, organisation…"
              label="Search speakers"
            />
            <DataTable.Filter
              label="Group"
              allLabel="All groups"
              value={filters.group ?? ''}
              onChange={(v) => setFilters((f) => ({ ...f, group: v || null }))}
              options={groups.map((g) => ({ value: g, label: g }))}
            />
            <DataTable.Filter
              label="Role"
              allLabel="All roles"
              value={filters.role ?? ''}
              onChange={(v) => setFilters((f) => ({ ...f, role: v || null }))}
              options={SPEAKER_ROLE_TYPES.map((r) => ({ value: r, label: SPEAKER_ROLE_LABELS[r] }))}
            />
            <label className="flex items-center gap-2 h-control px-2 text-sm text-on-surface cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={filters.unclaimedOnly}
                onChange={(e) => setFilters((f) => ({ ...f, unclaimedOnly: e.target.checked }))}
              />
              Not claimed yet
            </label>
            <DataTable.Reset active={filtered} onReset={resetFilters}>
              Reset filters
            </DataTable.Reset>
          </DataTable.Toolbar>
          {shown.length === 0 ? (
            <DataTable.Empty icon="search" title="No speakers match">
              <button type="button" onClick={resetFilters} className="btn-secondary mt-4">
                Reset filters
              </button>
            </DataTable.Empty>
          ) : (
            <DataTable.Body />
          )}
        </DataTable.Root>
      )}

      <RightPanel.Portal
        open={inspectorOpen}
        title={openId === 'new' ? 'New speaker' : 'Speaker'}
        onClose={() => void closeInspector()}
      >
        {inspectorOpen && (
          <SpeakerInspector
            key={openId ?? 'none'}
            eventId={eventId}
            speaker={openSpeakerRecord}
            nextDisplayOrder={nextSpeakerDisplayOrder(speakers)}
            onCancel={() => void closeInspector()}
            onSaved={(saved, wasNew) => {
              void load();
              if (wasNew && saved) {
                // Show the new speaker (now saved) in place of "new".
                setSpeakers((prev) => [...prev, saved]);
                record.replaceWith(saved.id);
              }
            }}
            onDeleted={() => {
              // Close first, in the same update as removing the row, so the
              // "couldn't be found" check never sees the deleted id.
              const deletedId = openId;
              leaveInspector();
              setSpeakers((prev) => prev.filter((s) => s.id !== deletedId));
              void load();
            }}
          />
        )}
      </RightPanel.Portal>

      <CsvImportModal<SpeakerCsvRow>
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
        title="Import speakers"
        templateFilename="speakers-template.csv"
        columns={SPEAKER_CSV_COLUMNS}
        sampleRows={SPEAKER_CSV_SAMPLES}
        parseRow={parseSpeakerCsvRow}
        importRow={importRow}
      />
    </div>
  );
}
