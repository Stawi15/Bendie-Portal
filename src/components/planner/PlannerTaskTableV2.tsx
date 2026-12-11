'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { useCopilotSelection } from '@/lib/copilotSelection';
import { CopilotSelectionChip } from '@/components/copilot/CopilotSelectionChip';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { StatusBadge } from '@/components/data/StatusBadge';
import { useDirtyGuard } from '@/components/form/DirtyGuard';
import { CellControls, useRecordAddress } from '@/components/planner/plannerTableParts';
import type { PlannerTaskClient } from '@/components/portal/PlannerTaskModal';
import { PRIORITY_VALUES, STATUS_VALUES, assigneeOptions, matchesTask, prunePending, withPending, type TaskFilters, type TaskStatus } from '@/lib/planner/tasks';

/*
 * Feature 044c — Tasks in the Studio 2.0 table. Same props and actions as today's
 * PlannerTaskList (the page owns loading and saving), with today's inline behaviour:
 * - managers change statuses in the row; changes are held as "Unsaved" and sent
 *   together by "Save N changes" (Feature 019), with per-row errors kept on failed rows;
 * - a self-assignee (no manage right) updates their own status and remarks in the row.
 * New: search, the open task highlighted and kept in the address, a phone list, and
 * unsaved status changes guarded by the Studio 2.0 unsaved-changes guard.
 */

type Props = {
  tasks: PlannerTaskClient[];
  canManage: boolean;
  callerPlannerProfileId: string | null;
  busyTaskId: number | null;
  onEdit: (task: PlannerTaskClient) => void;
  onDelete: (task: PlannerTaskClient) => void;
  onSelfAssigneeUpdate: (task: PlannerTaskClient, patch: { status?: string; remarks?: string }) => Promise<boolean>;
  onSaveStatuses?: (changes: { task: PlannerTaskClient; status: PlannerTaskClient['status'] }[]) => Promise<Record<number, string>>;
  onAdd?: () => void;
  onImport?: () => void;
  selectedId?: number | null;
};

type SelfDraft = { status: TaskStatus; remarks: string };

function StatusPill({ status }: { status: TaskStatus }) {
  if (status === 'Completed') return <StatusBadge.Done>Completed</StatusBadge.Done>;
  if (status === 'In Progress') return <StatusBadge.Info icon="pending">In progress</StatusBadge.Info>;
  return <StatusBadge.Neutral>Pending</StatusBadge.Neutral>;
}
function PriorityPill({ priority }: { priority: PlannerTaskClient['priority'] }) {
  if (priority === 'High') return <StatusBadge.Warning icon="priority_high">High</StatusBadge.Warning>;
  if (priority === 'Medium') return <StatusBadge.Info icon="drag_handle">Medium</StatusBadge.Info>;
  return <StatusBadge.Neutral icon="arrow_downward">Low</StatusBadge.Neutral>;
}
function formatDate(value: string | null) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
const statusSelect = (value: TaskStatus, onChange: (s: TaskStatus) => void, label: string, disabled: boolean, changed = false) => (
  <select
    className={`input !w-auto !py-1 text-xs ${changed ? 'ring-2 ring-offset-1 ring-primary/40' : ''}`}
    value={value}
    disabled={disabled}
    onChange={(e) => onChange(e.target.value as TaskStatus)}
    aria-label={label}
  >
    {STATUS_VALUES.map((s) => (
      <option key={s} value={s}>
        {s}
      </option>
    ))}
  </select>
);

export function PlannerTaskTableV2({ tasks, canManage, callerPlannerProfileId, busyTaskId, onEdit, onDelete, onSelfAssigneeUpdate, onSaveStatuses, onAdd, onImport, selectedId }: Props) {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<TaskFilters>({ status: 'all', priority: 'all', assignee: 'all' });
  const [pending, setPending] = useState<Record<number, TaskStatus>>({});
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);
  const [drafts, setDrafts] = useState<Record<number, SelfDraft>>({});

  // Today's rule: once a reload shows a pending status as saved, it's no longer pending.
  useEffect(() => setPending((p) => prunePending(p, tasks)), [tasks]);
  const pendingCount = Object.keys(pending).length;
  const selfDirty = Object.entries(drafts).some(([id, d]) => {
    const t = tasks.find((x) => x.taskId === Number(id));
    return !!t && (d.status !== t.status || d.remarks !== (t.remarks ?? ''));
  });
  // Today's list warned only on browser close; Studio 2.0 also guards in-app links.
  useDirtyGuard(pendingCount > 0 || selfDirty);

  useRecordAddress({
    param: 'task',
    items: tasks,
    getId: (t) => String(t.taskId),
    selectedId: selectedId != null ? String(selectedId) : null,
    canOpen: canManage,
    onOpen: onEdit,
    notFoundMessage: 'That task couldn’t be found.',
  });

  const people = useMemo(() => assigneeOptions(tasks), [tasks]);
  // 067b: opened from the Copilot's "Show these" → only those tasks until cleared.
  const { eventId } = useParams<{ eventId: string }>();
  const selection = useCopilotSelection(eventId, 'tasks');
  const picked = useMemo(() => (selection.ids ? tasks.filter((t) => selection.ids!.has(String(t.taskId))) : tasks), [tasks, selection.ids]);
  const shown = useMemo(() => picked.filter((t) => matchesTask(t, search, filters)), [picked, search, filters]);

  const setStatus = (t: PlannerTaskClient, s: TaskStatus) => {
    setPending((p) => withPending(p, t, s));
    setRowErrors((e) => {
      if (!(t.taskId in e)) return e;
      const next = { ...e };
      delete next[t.taskId];
      return next;
    });
  };
  const saveStatuses = async () => {
    if (!onSaveStatuses || pendingCount === 0) return;
    const changes = tasks.filter((t) => pending[t.taskId] !== undefined).map((t) => ({ task: t, status: pending[t.taskId] }));
    setSaving(true);
    try {
      const errors = await onSaveStatuses(changes);
      setRowErrors(errors);
      setPending((p) => Object.fromEntries(Object.entries(p).filter(([id]) => Number(id) in errors)) as Record<number, TaskStatus>);
    } finally {
      setSaving(false);
    }
  };
  const draftOf = (t: PlannerTaskClient): SelfDraft => drafts[t.taskId] ?? { status: t.status, remarks: t.remarks ?? '' };
  const isDraftDirty = (t: PlannerTaskClient) => {
    const d = draftOf(t);
    return d.status !== t.status || d.remarks !== (t.remarks ?? '');
  };
  const setDraft = (t: PlannerTaskClient, patch: Partial<SelfDraft>) => setDrafts((p) => ({ ...p, [t.taskId]: { ...draftOf(t), ...patch } }));
  const dropDraft = (t: PlannerTaskClient) =>
    setDrafts((p) => {
      const next = { ...p };
      delete next[t.taskId];
      return next;
    });
  const isSelf = (t: PlannerTaskClient) => !canManage && callerPlannerProfileId !== null && t.assignedProfileId === callerPlannerProfileId;

  if (tasks.length === 0) {
    return (
      <DataTable.Empty icon="task_alt" title="No tasks yet">
        {canManage && (
          <>
            <p className="text-sm text-on-surface-variant mt-1">Add one manually, paste from a spreadsheet, or import a CSV.</p>
            <div className="flex justify-center gap-2 mt-4">
              {onAdd && (
                <button type="button" className="btn-primary" onClick={onAdd}>
                  Add task
                </button>
              )}
              {onImport && (
                <button type="button" className="btn-secondary" onClick={onImport}>
                  Import spreadsheet
                </button>
              )}
            </div>
          </>
        )}
      </DataTable.Empty>
    );
  }

  const columns: DataTableColumn<PlannerTaskClient>[] = [
    {
      id: 'task',
      header: 'Task',
      sortValue: (t) => t.task.toLowerCase(),
      className: 'w-[30%]',
      cell: (t) => (
        <span className="block min-w-0">
          <span className="block font-medium text-on-surface truncate">{t.task}</span>
          <span className="block text-xs text-on-surface-variant truncate">{[t.category, t.taskCode].filter(Boolean).join(' · ')}</span>
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      sortValue: (t) => STATUS_VALUES.indexOf(pending[t.taskId] ?? t.status),
      cell: (t) => {
        const busy = busyTaskId === t.taskId;
        if (isSelf(t)) return <CellControls>{statusSelect(draftOf(t).status, (s) => setDraft(t, { status: s }), `Status of ${t.task}`, busy)}</CellControls>;
        if (canManage && onSaveStatuses)
          return (
            <CellControls className="block">
              {statusSelect(pending[t.taskId] ?? t.status, (s) => setStatus(t, s), `Status of ${t.task}`, busy || saving, pending[t.taskId] !== undefined)}
              {pending[t.taskId] !== undefined && !rowErrors[t.taskId] && <span className="block text-[11px] text-on-surface-variant mt-1">Unsaved</span>}
              {rowErrors[t.taskId] && <span className="block text-[11px] text-error mt-1">{rowErrors[t.taskId]}</span>}
            </CellControls>
          );
        return <StatusPill status={t.status} />;
      },
    },
    { id: 'priority', header: 'Priority', priority: 'secondary', sortValue: (t) => PRIORITY_VALUES.indexOf(t.priority), cell: (t) => <PriorityPill priority={t.priority} /> },
    { id: 'due', header: 'Due', priority: 'secondary', sortValue: (t) => t.dueDate ?? '', cell: (t) => <span className="text-on-surface-variant">{formatDate(t.dueDate)}</span> },
    { id: 'assignee', header: 'Assignee', sortValue: (t) => t.assignedProfileName ?? '', cell: (t) => <span className="block text-on-surface-variant truncate">{t.assignedProfileName ?? '—'}</span> },
    {
      id: 'actions',
      header: 'Actions',
      hideHeader: true,
      className: 'w-[96px]',
      cell: (t) => {
        const busy = busyTaskId === t.taskId;
        if (canManage)
          return (
            <CellControls className="inline-flex">
              <button type="button" onClick={() => onDelete(t)} disabled={busy} className="h-8 px-2 rounded-ui-sm text-xs font-medium text-error hover:bg-error/5">
                Delete<span className="sr-only"> {t.task}</span>
              </button>
            </CellControls>
          );
        if (!isSelf(t)) return null;
        return (
          <CellControls className="flex items-center justify-end gap-2">
            <input className="input !w-32 !py-1 text-xs" placeholder="Remarks" value={draftOf(t).remarks} onChange={(e) => setDraft(t, { remarks: e.target.value })} disabled={busy} aria-label={`Remarks on ${t.task}`} />
            {isDraftDirty(t) && (
              <button type="button" className="text-xs font-medium text-on-surface-variant hover:underline" disabled={busy} onClick={() => dropDraft(t)}>
                Cancel
              </button>
            )}
            <button
              type="button"
              className="btn-primary text-xs py-1.5"
              disabled={busy || !isDraftDirty(t)}
              onClick={async () => {
                const d = draftOf(t);
                if (await onSelfAssigneeUpdate(t, { status: d.status, remarks: d.remarks })) dropDraft(t);
              }}
            >
              Save
            </button>
          </CellControls>
        );
      },
    },
  ];

  const select = (label: string, value: string, onChange: (v: string) => void, options: [string, string][]) => (
    <label className="block">
      <span className="sr-only">{label}</span>
      <select className="input !w-auto" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <>
      {canManage && onSaveStatuses && pendingCount > 0 && (
        <div className="sticky top-0 z-10 mb-3 px-4 py-2.5 rounded-ui-lg border border-status-warning-border bg-status-warning-bg flex flex-wrap items-center justify-between gap-2" role="status">
          <p className="text-sm text-status-warning-fg">
            <span className="font-semibold">{pendingCount}</span> unsaved status change{pendingCount === 1 ? '' : 's'}
            {Object.keys(rowErrors).length > 0 && <span className="text-error"> · {Object.keys(rowErrors).length} could not be saved</span>}
          </p>
          <span className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={() => { setPending({}); setRowErrors({}); }} disabled={saving}>
              Discard
            </button>
            <button type="button" className="btn-primary" onClick={() => void saveStatuses()} disabled={saving}>
              {saving ? 'Saving…' : `Save ${pendingCount} change${pendingCount === 1 ? '' : 's'}`}
            </button>
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2 mb-3">
        {selection.ids && <CopilotSelectionChip count={picked.length} onClear={selection.clear} />}
        {select('Status', filters.status, (v) => setFilters((f) => ({ ...f, status: v as TaskFilters['status'] })), [['all', 'All statuses'], ...STATUS_VALUES.map((s) => [s, s] as [string, string])])}
        {select('Priority', filters.priority, (v) => setFilters((f) => ({ ...f, priority: v as TaskFilters['priority'] })), [['all', 'All priorities'], ...PRIORITY_VALUES.map((p) => [p, p] as [string, string])])}
        {select('Assignee', filters.assignee, (v) => setFilters((f) => ({ ...f, assignee: v })), [['all', 'All assignees'], ...people])}
        <div className="w-full sm:w-64">
          <label htmlFor="tasks-search" className="sr-only">
            Search tasks
          </label>
          <input id="tasks-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search task, code, category…" className="input" />
        </div>
      </div>
      {shown.length === 0 ? (
        <DataTable.Empty icon="search" title="No tasks match the current filters" />
      ) : (
        <DataTable.Root
          data={shown}
          columns={columns}
          getRowId={(t) => String(t.taskId)}
          onOpenRow={canManage ? (t) => onEdit(t) : undefined}
          selectedRowId={selectedId != null ? String(selectedId) : null}
          label="Tasks"
          rowLabel={(t) => (canManage ? `Edit ${t.task}` : t.task)}
          renderListItem={(t) => (
            <span className="block min-w-0">
              <span className="block font-medium text-sm text-on-surface truncate">{t.task}</span>
              <span className="block text-xs text-on-surface-variant truncate">
                {pending[t.taskId] ? `${pending[t.taskId]} (unsaved)` : t.status} · {t.priority} · {t.assignedProfileName ?? 'Unassigned'}
              </span>
            </span>
          )}
        >
          <DataTable.Body />
        </DataTable.Root>
      )}
    </>
  );
}
