import { describe, expect, it } from 'vitest';
import { accessSummary, matchesTeamMember, moduleCounts, type TeamMember } from './teamAccess';

const state = (isEnabled: boolean, hasBeenConfigured: boolean, preset = 'viewer') => ({
  isEnabled,
  hasBeenConfigured,
  preset,
  modules: [
    { key: 'overview', label: 'Overview', view: true, manage: null },
    { key: 'tasks', label: 'Tasks', view: true, manage: true },
    { key: 'vendors', label: 'Vendors', view: false, manage: false },
  ],
}) as unknown as TeamMember['state'];

describe('teamAccess (042)', () => {
  it('summarises access', () => {
    expect(accessSummary(state(true, true, 'manager'))).toEqual({ tone: 'on', label: 'On · Manager' });
    expect(accessSummary(state(false, false))).toEqual({ tone: 'not_set', label: 'Not set up yet' });
    expect(accessSummary(state(false, true))).toEqual({ tone: 'off', label: 'Off' });
  });
  it('counts modules only when on', () => {
    expect(moduleCounts(state(true, true))).toEqual({ view: 2, manage: 1 });
    expect(moduleCounts(state(false, true))).toEqual({ view: 0, manage: 0 });
  });
  it('hides attendees unless asked, and searches name or email', () => {
    const m = (role: string, name: string, email: string): TeamMember => ({ userId: name, role, fullName: name, email, avatarUrl: null, state: state(false, false) });
    expect(matchesTeamMember(m('attendee', 'A', 'a@x'), '', false)).toBe(false);
    expect(matchesTeamMember(m('attendee', 'A', 'a@x'), '', true)).toBe(true);
    expect(matchesTeamMember(m('staff', 'Sam', 'sam@x'), 'SAM@', false)).toBe(true);
  });
});
