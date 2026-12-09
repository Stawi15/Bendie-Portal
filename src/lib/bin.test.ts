import { describe, expect, it } from 'vitest';
import { BIN_DAYS, binMessage, daysLeft, eventDeleteMessage } from './bin';

describe('bin (066)', () => {
  it('turns the database’s reasons into sentences that say what to do', () => {
    expect(binMessage('organization_has_events', 'x')).toMatch(/Delete them first/);
    expect(binMessage('ERROR: organization_in_bin', 'x')).toMatch(/Restore the organisation first/);
    expect(binMessage('forbidden', 'x')).toMatch(/permission/);
    expect(binMessage('something else', 'Try again.')).toBe('Try again.');
    expect(binMessage(null, 'Try again.')).toBe('Try again.');
  });

  it('counts whole days left, never below zero', () => {
    const now = new Date('2027-01-01T12:00:00Z');
    expect(daysLeft('2027-01-31T12:00:00Z', now)).toBe(30);
    expect(daysLeft('2027-01-01T18:00:00Z', now)).toBe(1);
    expect(daysLeft('2026-12-31T12:00:00Z', now)).toBe(0);
  });

  it('explains what deleting does, and what happens to Bendie Planner', () => {
    expect(BIN_DAYS).toBe(30);
    const plain = eventDeleteMessage('Summit', false);
    expect(plain).toMatch(/goes to the bin/);
    expect(plain).toMatch(/30 days/);
    expect(plain).not.toMatch(/Planner/);
    expect(eventDeleteMessage('Summit', true)).toMatch(/stays in Bendie Planner, and is unlinked/);
  });
});
