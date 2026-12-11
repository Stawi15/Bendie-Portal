'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { useCopilotSelection } from '@/lib/copilotSelection';
import { CopilotSelectionChip } from '@/components/copilot/CopilotSelectionChip';
import type { ListKey } from '@/lib/ai/analysis/catalog';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { CellControls, FilterTabs, NotesCell, StageToggle, useRecordAddress } from '@/components/planner/plannerTableParts';
import type { PlannerVendorItemClient } from '@/components/portal/PlannerVendorModal';
import type { PlannerChecklistItemClient } from '@/components/portal/PlannerChecklistModal';
import { matchesChecklist, matchesVendor, type ChecklistFilter, type VendorFilter } from '@/lib/planner/stages';

/*
 * Feature 044b — Vendors and Checklist in the Studio 2.0 table. Same props and actions
 * as today's lists (PlannerVendorList, PlannerChecklistList); the page owns loading and
 * saving. Stage ticks and notes stay inline, as today. A row opens today's editor (in the
 * side panel, 043) and is kept in the address. Stage filters show what's still to do.
 */

type Stage<T, K extends string> = { key: K; label: string; isSet: (t: T) => boolean; at: (t: T) => string | null; by: (t: T) => string | null };

type Config<T, K extends string, F extends string> = {
  /** 067b: the Copilot list this table can narrow to ("Show these"); null when it can't. */
  selection: ListKey | null;
  label: string;
  param: string;
  notFound: string;
  name: (t: T) => string;
  sub: (t: T) => string | null;
  stages: Stage<T, K>[];
  extraColumns: DataTableColumn<T>[];
  filters: { value: F; label: string }[];
  matches: (t: T, search: string, filter: F) => boolean;
  searchPlaceholder: string;
  emptyIcon: string;
  emptyTitle: string;
  emptyText: string;
  addLabel: string;
};

type Props<T, K extends string> = {
  items: T[];
  canManage: boolean;
  busyItemId: number | null;
  onToggleStage: (item: T, stage: K, next: boolean) => void;
  onSaveNotes: (item: T, notes: string) => Promise<boolean>;
  onDelete: (item: T) => void;
  onEdit: (item: T) => void;
  onAdd?: () => void;
  onImportCsv?: () => void;
  /** The item open in the editor (highlighted, kept in the address). */
  selectedId?: number | null;
};

function StageItemsTable<T extends { id: number; notes: string | null }, K extends string, F extends string>({
  config,
  items,
  canManage,
  busyItemId,
  onToggleStage,
  onSaveNotes,
  onDelete,
  onEdit,
  onAdd,
  onImportCsv,
  selectedId,
}: Props<T, K> & { config: Config<T, K, F> }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<F>(config.filters[0].value);
  const { eventId } = useParams<{ eventId: string }>();
  const selection = useCopilotSelection(eventId, config.selection);
  const picked = useMemo(() => (selection.ids ? items.filter((t) => selection.ids!.has(String(t.id))) : items), [items, selection.ids]);
  const shown = useMemo(() => picked.filter((t) => config.matches(t, search, filter)), [picked, search, filter, config]);
  useRecordAddress({
    param: config.param,
    items,
    getId: (t) => String(t.id),
    selectedId: selectedId != null ? String(selectedId) : null,
    canOpen: canManage,
    onOpen: onEdit,
    notFoundMessage: config.notFound,
  });

  if (items.length === 0) {
    return (
      <DataTable.Empty icon={config.emptyIcon} title={config.emptyTitle}>
        {canManage && (onAdd || onImportCsv) && (
          <>
            <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">{config.emptyText}</p>
            <div className="flex justify-center gap-2 mt-4">
              {onImportCsv && (
                <button type="button" className="btn-secondary" onClick={onImportCsv}>
                  Import spreadsheet
                </button>
              )}
              {onAdd && (
                <button type="button" className="btn-primary" onClick={onAdd}>
                  {config.addLabel}
                </button>
              )}
            </div>
          </>
        )}
      </DataTable.Empty>
    );
  }

  const columns: DataTableColumn<T>[] = [
    {
      id: 'item',
      header: 'Item',
      sortValue: (t) => config.name(t).toLowerCase(),
      className: 'w-[26%]',
      cell: (t) => (
        <span className="block min-w-0">
          <span className="block font-medium text-on-surface truncate">{config.name(t)}</span>
          {config.sub(t) && <span className="block text-xs text-on-surface-variant truncate">{config.sub(t)}</span>}
        </span>
      ),
    },
    ...config.extraColumns,
    ...config.stages.map<DataTableColumn<T>>((s) => ({
      id: s.key,
      header: s.label,
      sortValue: (t) => (s.isSet(t) ? 1 : 0),
      cell: (t) => (
        <StageToggle
          label={s.label}
          itemName={config.name(t)}
          isSet={s.isSet(t)}
          at={s.at(t)}
          byName={s.by(t)}
          disabled={!canManage || busyItemId === t.id}
          onChange={(next) => onToggleStage(t, s.key, next)}
        />
      ),
    })),
    {
      id: 'notes',
      header: 'Notes',
      priority: 'secondary',
      cell: (t) => <NotesCell itemName={config.name(t)} notes={t.notes} canManage={canManage} busy={busyItemId === t.id} onSave={(n) => onSaveNotes(t, n)} />,
    },
    ...(canManage
      ? ([
          {
            id: 'actions',
            header: 'Actions',
            hideHeader: true,
            className: 'w-[84px]',
            cell: (t: T) => (
              <CellControls className="inline-flex">
                <button type="button" onClick={() => onDelete(t)} disabled={busyItemId === t.id} className="h-8 px-2 rounded-ui-sm text-xs font-medium text-error hover:bg-error/5">
                  Delete<span className="sr-only"> {config.name(t)}</span>
                </button>
              </CellControls>
            ),
          },
        ] as DataTableColumn<T>[])
      : []),
  ];

  const searchId = `${config.param}-search`;
  return (
    <>
      <div className="flex flex-wrap items-end gap-2 mb-3">
        {selection.ids && <CopilotSelectionChip count={picked.length} onClear={selection.clear} />}
        <FilterTabs label="Still to do" options={config.filters} value={filter} onChange={setFilter} />
        <div className="w-full sm:w-72">
          <label htmlFor={searchId} className="sr-only">
            Search {config.label.toLowerCase()}
          </label>
          <input id={searchId} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={config.searchPlaceholder} className="input" />
        </div>
      </div>
      {shown.length === 0 ? (
        <DataTable.Empty icon="search" title="Nothing matches" />
      ) : (
        <DataTable.Root
          data={shown}
          columns={columns}
          getRowId={(t) => String(t.id)}
          // Today only managers edit item details; others see the list (and tick stages if allowed).
          onOpenRow={canManage ? (t) => onEdit(t) : undefined}
          selectedRowId={selectedId != null ? String(selectedId) : null}
          label={config.label}
          rowLabel={(t) => (canManage ? `Edit ${config.name(t)}` : config.name(t))}
          renderListItem={(t) => (
            <span className="block min-w-0">
              <span className="block font-medium text-sm text-on-surface truncate">{config.name(t)}</span>
              <span className="block text-xs text-on-surface-variant truncate">{config.stages.map((s) => `${s.label} ${s.isSet(t) ? '✓' : '—'}`).join(' · ')}</span>
            </span>
          )}
        >
          <DataTable.Body />
        </DataTable.Root>
      )}
    </>
  );
}

type VendorStage = 'isPacked' | 'isLoaded' | 'isOnSite';
const VENDOR_CONFIG: Config<PlannerVendorItemClient, VendorStage, VendorFilter> = {
  selection: 'vendors',
  label: 'Vendor items',
  param: 'item',
  notFound: 'That vendor item couldn’t be found.',
  name: (v) => v.description,
  sub: (v) => v.category || null,
  stages: [
    { key: 'isPacked', label: 'Packed', isSet: (v) => v.isPacked, at: (v) => v.packedAt, by: (v) => v.packedByName },
    { key: 'isLoaded', label: 'Loaded', isSet: (v) => v.isLoaded, at: (v) => v.loadedAt, by: (v) => v.loadedByName },
    { key: 'isOnSite', label: 'On-site', isSet: (v) => v.isOnSite, at: (v) => v.onSiteAt, by: (v) => v.onSiteByName },
  ],
  extraColumns: [
    {
      id: 'quantity',
      header: 'Quantity',
      priority: 'secondary',
      cell: (v) => <span className="text-on-surface-variant">{[v.quantityText, v.unit].filter(Boolean).join(' ') || '—'}</span>,
    },
  ],
  filters: [
    { value: 'all', label: 'All' },
    { value: 'not_packed', label: 'Not packed' },
    { value: 'not_loaded', label: 'Not loaded' },
    { value: 'not_on_site', label: 'Not on-site' },
  ],
  matches: matchesVendor,
  searchPlaceholder: 'Search item, category or notes…',
  emptyIcon: 'inventory_2',
  emptyTitle: 'No vendor items yet',
  emptyText: 'Add items one at a time, or import several using the spreadsheet template.',
  addLabel: 'Add Vendor Item',
};

type ChecklistStage = 'isSourced' | 'isOnSite';
const CHECKLIST_CONFIG: Config<PlannerChecklistItemClient, ChecklistStage, ChecklistFilter> = {
  selection: null,
  label: 'Checklist items',
  param: 'item',
  notFound: 'That checklist item couldn’t be found.',
  name: (c) => c.itemName,
  sub: (c) => c.category || null,
  stages: [
    { key: 'isSourced', label: 'Sourced', isSet: (c) => c.isSourced, at: (c) => c.sourcedAt, by: (c) => c.sourcedByName },
    { key: 'isOnSite', label: 'On-site', isSet: (c) => c.isOnSite, at: (c) => c.onSiteAt, by: (c) => c.onSiteByName },
  ],
  extraColumns: [
    {
      id: 'quantity',
      header: 'Quantity / spec',
      priority: 'secondary',
      cell: (c) => <span className="block text-on-surface-variant truncate">{[c.quantityText, c.specification].filter(Boolean).join(' · ') || '—'}</span>,
    },
    {
      id: 'day',
      header: 'Day',
      priority: 'secondary',
      sortValue: (c) => c.dayNumber ?? c.eventDayDate ?? '',
      cell: (c) => <span className="text-on-surface-variant">{c.dayNumber ? `Day ${c.dayNumber}` : c.eventDayDate ? c.eventDayDate : '—'}</span>,
    },
    { id: 'owner', header: 'Owner', priority: 'secondary', sortValue: (c) => c.ownerName ?? '', cell: (c) => <span className="text-on-surface-variant">{c.ownerName ?? '—'}</span> },
  ],
  filters: [
    { value: 'all', label: 'All' },
    { value: 'not_sourced', label: 'Not sourced' },
    { value: 'not_on_site', label: 'Not on-site' },
  ],
  matches: matchesChecklist,
  searchPlaceholder: 'Search item, category, owner or notes…',
  emptyIcon: 'checklist',
  emptyTitle: 'No checklist items yet',
  emptyText: 'Add items one at a time, or import several using the spreadsheet template.',
  addLabel: 'Add Checklist Item',
};

export function PlannerVendorTableV2(props: Props<PlannerVendorItemClient, VendorStage>) {
  return <StageItemsTable config={VENDOR_CONFIG} {...props} />;
}
export function PlannerChecklistTableV2(props: Props<PlannerChecklistItemClient, ChecklistStage>) {
  return <StageItemsTable config={CHECKLIST_CONFIG} {...props} />;
}
