import { describe, expect, it } from 'vitest';
import { comingUp, matchesProduct, needsAttention } from './home';

const now = new Date('2026-12-03T10:00:00Z');
const ev = (id: string, status: string, starts: string | null, ends: string | null) => ({ id, name: id, status, starts_at: starts, ends_at: ends });
const events = [
  ev('past', 'published', '2026-11-01T08:00:00Z', '2026-11-02T18:00:00Z'),
  ev('soon', 'published', '2026-12-10T08:00:00Z', '2026-12-11T18:00:00Z'),
  ev('later', 'published', '2027-02-01T08:00:00Z', '2027-02-02T18:00:00Z'),
  ev('live', 'published', '2026-12-02T08:00:00Z', '2026-12-04T18:00:00Z'),
];
const s = (eventId: string, blocking: number, warnings: number) => ({ eventId, headline: blocking ? 'not_ready' : warnings ? 'ready_with_warnings' : 'ready', blocking, warnings }) as const;

describe('org home (047a)', () => {
  it('needs attention: current events only, most blocking first', () => {
    const rows = needsAttention(events, { past: s('past', 5, 0), soon: s('soon', 1, 2), later: s('later', 3, 0), live: s('live', 0, 1) }, now);
    expect(rows.map((r) => r.event.id)).toEqual(['later', 'soon', 'live']);
  });
  it('a ready event is not listed', () => {
    expect(needsAttention(events, { soon: s('soon', 0, 0) }, now)).toEqual([]);
  });
  it('coming up: active and upcoming, soonest first', () => {
    expect(comingUp(events, 5, now).map((e) => e.id)).toEqual(['live', 'soon', 'later']);
    expect(comingUp(events, 1, now).map((e) => e.id)).toEqual(['live']);
  });
  it('drafts count by their dates: a finished draft is not current, a future draft is coming up', () => {
    const drafts = [ev('oldDraft', 'draft', '2026-11-26T08:00:00Z', '2026-11-28T18:00:00Z'), ev('newDraft', 'draft', '2027-03-10T08:00:00Z', '2027-03-11T18:00:00Z')];
    expect(comingUp(drafts, 5, now).map((e) => e.id)).toEqual(['newDraft']);
    expect(needsAttention(drafts, { oldDraft: s('oldDraft', 1, 0), newDraft: s('newDraft', 0, 1) }, now).map((r) => r.event.id)).toEqual(['newDraft']);
  });
  it('product filter', () => {
    const products = { soon: { bendie: true, planner: false } };
    expect(matchesProduct('soon', products, 'bendie')).toBe(true);
    expect(matchesProduct('soon', products, 'planner')).toBe(false);
    expect(matchesProduct('x', products, 'all')).toBe(true);
  });
});
