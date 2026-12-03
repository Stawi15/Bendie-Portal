import { describe, expect, it } from 'vitest';
import { areaLabel, describeAction, describeEntry, extractHeadline, friendlyArea, type AuditEntry } from './activityPresentation';

const entry = (over: Partial<AuditEntry>): AuditEntry =>
  ({ id: '1', table_name: 'teams', action: 'INSERT', row_id: 'r', diff: { name: 'Crew' }, created_at: '2026-12-03T10:00:00Z', actor_user_id: 'u1', profiles: { full_name: 'Ann Mwangi', avatar_url: null, email: null }, ...over }) as AuditEntry;

describe('describeEntry (047c)', () => {
  it('without studio2, says exactly what the current page said', () => {
    for (const e of [
      entry({}),
      entry({ table_name: 'organization_assets', action: 'DELETE', diff: { name: 'logo.png' } }),
      entry({ table_name: 'team_members', action: 'INSERT', diff: { user_id: 'p9' } }),
      entry({ table_name: 'some_new_table', action: 'UPDATE', profiles: null }),
    ]) {
      const t = describeEntry(e, { p9: 'Joy Otieno' });
      const subject = e.table_name === 'team_members' ? 'Joy Otieno' : undefined;
      expect(t.actionLine).toBe(describeAction(e, subject));
      expect(t.headline).toBe(extractHeadline(e));
      expect(t.area).toBe(friendlyArea(e.table_name));
    }
  });

  it('falls back to the email, then "Someone", for the actor', () => {
    expect(describeEntry(entry({ profiles: { full_name: null, avatar_url: null, email: 'a@b.c' } }), {}).actorName).toBe('a@b.c');
    expect(describeEntry(entry({ profiles: null }), {}).actorName).toBe('Someone');
  });

  it('studio2 calls organisation assets the Library; other tables unchanged', () => {
    const lib = describeEntry(entry({ table_name: 'organization_assets', action: 'INSERT', diff: { name: 'logo.png' } }), {}, true);
    expect(lib.actionLine).toBe('added an image to the Library');
    expect(lib.area).toBe('Library');
    expect(lib.headline).toBe('logo.png');
    const team = describeEntry(entry({}), {}, true);
    expect(team.actionLine).toBe('created a team');
    expect(team.area).toBe('Teams');
    expect(areaLabel('organization_assets')).toBe('Assets');
    expect(areaLabel('organization_assets', true)).toBe('Library');
  });
});
