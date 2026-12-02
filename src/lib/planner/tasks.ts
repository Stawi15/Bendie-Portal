/**
 * Feature 044c — Tasks table (pure): search and today's three filters (status, priority,
 * assignee), the assignee options, and the batched status edits (Feature 019): a pending
 * status equal to the saved one is not a change.
 */

export type TaskStatus = 'Pending' | 'In Progress' | 'Completed';
export type TaskPriority = 'Low' | 'Medium' | 'High';
export const STATUS_VALUES: TaskStatus[] = ['Pending', 'In Progress', 'Completed'];
export const PRIORITY_VALUES: TaskPriority[] = ['Low', 'Medium', 'High'];

type TaskLike = {
  taskId: number;
  taskCode: string;
  task: string;
  category: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  remarks: string | null;
  assignedProfileId: string | null;
  assignedProfileName: string | null;
};

export type TaskFilters = { status: 'all' | TaskStatus; priority: 'all' | TaskPriority; assignee: string };

export function matchesTask(t: TaskLike, search: string, f: TaskFilters): boolean {
  const q = search.trim().toLowerCase();
  if (q && !`${t.task} ${t.taskCode} ${t.category ?? ''} ${t.assignedProfileName ?? ''} ${t.remarks ?? ''}`.toLowerCase().includes(q)) return false;
  if (f.status !== 'all' && t.status !== f.status) return false;
  if (f.priority !== 'all' && t.priority !== f.priority) return false;
  if (f.assignee !== 'all' && t.assignedProfileId !== f.assignee) return false;
  return true;
}

export function assigneeOptions(tasks: TaskLike[]): [string, string][] {
  const seen = new Map<string, string>();
  for (const t of tasks) if (t.assignedProfileId) seen.set(t.assignedProfileId, t.assignedProfileName ?? 'Unnamed staff member');
  return Array.from(seen.entries());
}

/** Set or clear one pending status (choosing the saved value again clears it). */
export function withPending(pending: Record<number, TaskStatus>, t: { taskId: number; status: TaskStatus }, status: TaskStatus): Record<number, TaskStatus> {
  const next = { ...pending };
  if (status === t.status) delete next[t.taskId];
  else next[t.taskId] = status;
  return next;
}

/** After a reload, drop pending edits the server now already has. */
export function prunePending(pending: Record<number, TaskStatus>, tasks: { taskId: number; status: TaskStatus }[]): Record<number, TaskStatus> {
  let changed = false;
  const next = { ...pending };
  for (const t of tasks) if (next[t.taskId] === t.status) {
    delete next[t.taskId];
    changed = true;
  }
  return changed ? next : pending;
}
