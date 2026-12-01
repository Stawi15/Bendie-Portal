'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useLatestRequest } from '@/lib/useLatestRequest';
import { useConfirm } from '@/contexts/ConfirmContext';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { CsvImportModal } from '@/components/portal/CsvImportModal';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { StatusBadge } from '@/components/data/StatusBadge';
import { ReorderButtons } from '@/components/data/ReorderButtons';
import { AllEventsBadge } from '@/components/data/AllEventsBadge';
import { useRecordParam } from '@/components/data/useRecordParam';
import { RightPanel } from '@/components/shell/RightPanel';
import { ExpoInspector } from '@/components/entities/ExpoInspector';
import { nextOrder, reorderWithin, saveOrder } from '@/lib/content/order';
import {
  EXPO_CSV_COLUMNS,
  EXPO_CSV_SAMPLES,
  importExpoRow,
  listExpo,
  matchesExpo,
  parseExpoCsvRow,
  type ExpoCsvRow,
  type ExpoFilters,
  type ExpoSpace,
} from '@/lib/content/expo';

/*
 * Feature 035 — Expo directory in the Studio 2.0 layout: table in saved order
 * (search, exhibitor/sponsor and "All events" filters), ↑/↓ while unfiltered, and
 * the entry inspector beside it (`?entry=<id>|new`).
 */

const NO_FILTERS: ExpoFilters = { kind: '', allEvents: false };
/** Spreadsheet row positions of parsed import rows (the row objects are passed back to importRow). */
const importPositions = new WeakMap<ExpoCsvRow, number>();

function Logo({ s, size = 40 }: { s: ExpoSpace; size?: number }) {
  return s.image_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={s.image_url} alt="" width={size} height={size} className="rounded-ui-md object-cover flex-shrink-0 bg-surface-container-low" style={{ width: size, height: size }} />
  ) : (
    <span className="rounded-ui-md bg-surface-container-low flex items-center justify-center flex-shrink-0" style={{ width: size, height: size }} aria-hidden="true">
      <span className="material-symbols-outlined text-on-surface-variant/60 text-[20px]">storefront</span>
    </span>
  );
}

function Badges({ s }: { s: ExpoSpace }) {
  return (
    <span className="flex flex-wrap gap-1">
      {s.is_exhibitor && <StatusBadge.Neutral icon="storefront">Exhibitor</StatusBadge.Neutral>}
      {s.is_sponsor && <StatusBadge.Neutral icon="workspace_premium">Sponsor</StatusBadge.Neutral>}
      {s.event_id === null && <AllEventsBadge />}
    </span>
  );
}

export function ExpoPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const confirm = useConfirm();
  const startRequest = useLatestRequest();
  const record = useRecordParam('entry');
  const [entries, setEntries] = useState<ExpoSpace[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<ExpoFilters>(NO_FILTERS);
  const [csvOpen, setCsvOpen] = useState(false);
  const [moving, setMoving] = useState(false);

  const load = useCallback(async () => {
    const signal = startRequest();
    const { data, error } = await listExpo(supabase, eventId).abortSignal(signal);
    if (signal.aborted) return;
    if (error) return setStatus((s) => (s === 'ready' ? s : 'error'));
    setEntries((data ?? []) as ExpoSpace[]);
    setStatus('ready');
  }, [eventId, startRequest]);
  useEffect(() => {
    if (eventId) void load();
  }, [eventId, load]);

  const shown = useMemo(() => entries.filter((s) => matchesExpo(s, search, filters)), [entries, search, filters]);
  const filtered = !!search.trim() || !!filters.kind || filters.allEvents;
  const reset = () => {
    setSearch('');
    setFilters(NO_FILTERS);
  };

  const openId = record.openId;
  const openEntry = openId && openId !== 'new' ? (entries.find((s) => s.id === openId) ?? null) : null;
  const inspectorOpen = openId === 'new' || !!openEntry;
  useEffect(() => {
    if (status !== 'ready' || !openId || openId === 'new') return;
    if (!entries.some((s) => s.id === openId)) {
      toast.error('That entry couldn’t be found.');
      record.clearUnknown();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, openId, entries]);

  const move = async (s: ExpoSpace, dir: 'up' | 'down') => {
    const updates = reorderWithin(entries, s.id, dir);
    if (!updates.length) return;
    // The order of "All events" entries is shared by every event.
    if (updates.some((u) => entries.find((e) => e.id === u.id)?.event_id === null)) {
      const ok = await confirm({
        title: 'Change the order on every event?',
        message: 'This move changes the position of an entry shown on every event, so the order changes there too.',
        confirmLabel: 'Move',
      });
      if (!ok) return;
    }
    setMoving(true);
    const { error } = await saveOrder(supabase, 'expo_spaces', updates);
    setMoving(false);
    if (error) toast.error(error);
    await load();
  };
  const position = (s: ExpoSpace) => {
    const i = entries.findIndex((e) => e.id === s.id);
    return { canUp: i > 0, canDown: i < entries.length - 1 };
  };

  const columns: DataTableColumn<ExpoSpace>[] = [
    {
      id: 'name',
      header: 'Exhibitor or sponsor',
      cell: (s) => (
        <span className="flex items-center gap-3 min-w-0">
          <Logo s={s} />
          <span className="min-w-0">
            <span className="block font-medium text-on-surface truncate">{s.name}</span>
            {s.summary && <span className="block text-xs text-on-surface-variant truncate">{s.summary}</span>}
          </span>
        </span>
      ),
    },
    { id: 'type', header: 'Type', className: 'w-[26%]', cell: (s) => <Badges s={s} /> },
    {
      id: 'chips',
      header: 'Chips',
      priority: 'secondary',
      className: 'w-[18%]',
      cell: (s) => <span className="text-xs text-on-surface-variant truncate block">{s.chips.join(', ') || '—'}</span>,
    },
    ...(!filtered
      ? [{ id: 'order', header: 'Order', className: 'w-[96px]', cell: (s: ExpoSpace) => <ReorderButtons label={s.name} {...position(s)} onMove={(d) => void move(s, d)} disabled={moving} /> }]
      : []),
  ];

  const addButton = (
    <button type="button" onClick={() => void record.open('new')} className="btn-primary">
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        add
      </span>{' '}
      Add exhibitor or sponsor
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
        <SectionHeader sectionKey="expo" desc={`${entries.length} exhibitor${entries.length !== 1 ? 's' : ''} and sponsor${entries.length !== 1 ? 's' : ''} in the directory`} />
        <div className="flex flex-wrap gap-2 w-full sm:w-auto sm:flex-shrink-0">
          {importButton}
          {addButton}
        </div>
      </div>

      {status === 'loading' ? (
        <DataTable.Loading />
      ) : status === 'error' ? (
        <DataTable.Error title="We couldn’t load the expo directory." onRetry={() => { setStatus('loading'); void load(); }} />
      ) : entries.length === 0 ? (
        <DataTable.Empty icon="storefront" title="No exhibitors or sponsors yet">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
            The companies attendees can browse in the app’s Expo directory, with their offer and contact details.
          </p>
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            {addButton}
            {importButton}
          </div>
        </DataTable.Empty>
      ) : (
        <DataTable.Root
          data={shown}
          columns={columns}
          getRowId={(s) => s.id}
          onOpenRow={(s) => void record.open(s.id)}
          selectedRowId={openEntry?.id ?? null}
          label="Expo directory"
          rowLabel={(s) => s.name}
          renderListItem={(s) => (
            <span className="flex items-center gap-3 min-w-0">
              <Logo s={s} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-sm text-on-surface truncate">{s.name}</span>
                <Badges s={s} />
              </span>
            </span>
          )}
        >
          <DataTable.Toolbar>
            <DataTable.Search value={search} onChange={setSearch} placeholder="Search name or summary…" label="Search the directory" />
            <DataTable.Filter
              label="Type"
              allLabel="Exhibitors and sponsors"
              value={filters.kind}
              onChange={(v) => setFilters((f) => ({ ...f, kind: v as ExpoFilters['kind'] }))}
              options={[
                { value: 'exhibitor', label: 'Exhibitors' },
                { value: 'sponsor', label: 'Sponsors' },
              ]}
            />
            <label className="flex items-center gap-2 h-control px-2 text-sm text-on-surface cursor-pointer">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={filters.allEvents} onChange={(e) => setFilters((f) => ({ ...f, allEvents: e.target.checked }))} />
              All events only
            </label>
            <DataTable.Reset active={filtered} onReset={reset}>
              Reset filters
            </DataTable.Reset>
          </DataTable.Toolbar>
          {shown.length === 0 ? (
            <DataTable.Empty icon="search" title="No entries match">
              <button type="button" onClick={reset} className="btn-secondary mt-4">
                Reset filters
              </button>
            </DataTable.Empty>
          ) : (
            <DataTable.Body />
          )}
        </DataTable.Root>
      )}

      <RightPanel.Portal open={inspectorOpen} title={openId === 'new' ? 'New exhibitor or sponsor' : 'Exhibitor or sponsor'} onClose={() => void record.close()}>
        {inspectorOpen && (
          <>
            {openEntry && !filtered && (
              <div className="flex items-center justify-between gap-2 mb-4 text-sm text-on-surface-variant">
                <span>Position in the directory</span>
                <ReorderButtons label={openEntry.name} {...position(openEntry)} onMove={(d) => void move(openEntry, d)} disabled={moving} />
              </div>
            )}
            <ExpoInspector
              key={openId ?? 'none'}
              eventId={eventId}
              entry={openEntry}
              entries={entries}
              onCancel={() => void record.close()}
              onSaved={async (id, wasNew, stayNew) => {
                await load();
                if (wasNew && !stayNew) record.replaceWith(id);
              }}
              onDeleted={() => {
                const deletedId = openId;
                record.leave();
                setEntries((prev) => prev.filter((s) => s.id !== deletedId));
                void load();
              }}
            />
          </>
        )}
      </RightPanel.Portal>

      <CsvImportModal<ExpoCsvRow>
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        onImported={() => void load()}
        title="Import expo directory"
        templateFilename="expo-template.csv"
        columns={EXPO_CSV_COLUMNS}
        sampleRows={EXPO_CSV_SAMPLES}
        parseRow={(raw, rowIndex) => {
          const result = parseExpoCsvRow(raw, rowIndex);
          if (result.data) importPositions.set(result.data, rowIndex);
          return result;
        }}
        // Each imported row keeps its spreadsheet position at the end of the directory (review 035 #4).
        importRow={(row) => importExpoRow(supabase, eventId, row, nextOrder(entries) + (importPositions.get(row) ?? 0))}
      />
    </div>
  );
}
