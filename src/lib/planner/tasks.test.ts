import { describe, expect, it } from 'vitest';
import { assigneeOptions, matchesTask, prunePending, withPending } from './tasks';

const t = (id: number, extra = {}) => ({ taskId: id, taskCode: `T-${id}`, task: `Task ${id}`, category: 'AV', status: 'Pending' as const, priority: 'High' as const, remarks: null, assignedProfileId: 'p1', assignedProfileName: 'Sam', ...extra });
const all = { status: 'all' as const, priority: 'all' as const, assignee: 'all' };

describe('tasks table (044c)', () => {
  it('search and filters', () => {
    expect(matchesTask(t(1), 'sam', all)).toBe(true);
    expect(matchesTask(t(1), 't-1', all)).toBe(true);
    expect(matchesTask(t(1), '', { ...all, status: 'Completed' })).toBe(false);
    expect(matchesTask(t(1), '', { ...all, assignee: 'p2' })).toBe(false);
  });
  it('assignee options are unique', () => {
    expect(assigneeOptions([t(1), t(2), t(3, { assignedProfileId: null })])).toEqual([['p1', 'Sam']]);
  });
  it('pending status edits (Feature 019)', () => {
    const p = withPending({}, t(1), 'Completed');
    expect(p).toEqual({ 1: 'Completed' });
    expect(withPending(p, t(1), 'Pending')).toEqual({});
    expect(prunePending(p, [{ taskId: 1, status: 'Completed' }])).toEqual({});
    expect(prunePending(p, [{ taskId: 1, status: 'Pending' }])).toBe(p);
  });
});
