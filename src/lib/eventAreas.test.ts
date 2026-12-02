import { describe, expect, it } from 'vitest';
import { EVENT_SECTIONS } from './eventSectionMeta';
import { EVENT_AREA_LABELS, EVENT_AREA_ORDER, groupSectionsByArea, v2ActiveKey, v2Sections, v2Steps } from './eventAreas';

describe('event areas', () => {
  it('gives every one of the 32 sections exactly one known area', () => {
    expect(EVENT_SECTIONS).toHaveLength(32);
    for (const s of EVENT_SECTIONS) expect(Object.keys(EVENT_AREA_LABELS)).toContain(s.area);
  });

  it('matches the data-model counts (2/4/6/3/5/10 + 2 utilities)', () => {
    const count = (a: string) => EVENT_SECTIONS.filter((s) => s.area === a).length;
    expect(EVENT_AREA_ORDER.map(count)).toEqual([2, 4, 6, 3, 5, 10]);
    expect(count('utility')).toBe(2);
  });

  it('groups in sidebar order, drops empty areas and separates utilities', () => {
    const pick = (...keys: string[]) => EVENT_SECTIONS.filter((s) => keys.includes(s.key));
    const { areas, utilities } = groupSectionsByArea(
      pick('news', 'dashboard', 'activity-log', 'basics')
    );
    expect(areas.map((a) => a.area)).toEqual(['overview', 'setup', 'content']);
    expect(utilities.map((s) => s.key)).toEqual(['activity-log']);
  });
});


describe('v2 Setup journey (039)', () => {
  const setup = EVENT_SECTIONS.filter((s) => ['basics', 'hero', 'theme', 'terminology', 'facilitators'].includes(s.key));
  const key = (s: { key: string } | null) => s?.key ?? null;
  it('renames and merges', () => {
    const shown = v2Sections(setup);
    expect(shown.map((s) => s.label)).toEqual(expect.arrayContaining(['Event details', 'App appearance', 'Wording']));
    expect(shown.some((s) => s.key === 'theme')).toBe(false);
    expect(v2ActiveKey('theme')).toBe('hero');
  });
  it('skips the merged step in previous/next', () => {
    const byKey = (k: string) => setup.find((s) => s.key === k)!;
    const j = ['basics', 'hero', 'theme', 'terminology', 'facilitators'].map(byKey);
    expect(key(v2Steps(j, 'hero', byKey('basics'), byKey('theme')).next)).toBe('terminology');
    expect(key(v2Steps(j, 'terminology', byKey('theme'), byKey('facilitators')).previous)).toBe('hero');
    const onTheme = v2Steps(j, 'theme', byKey('hero'), byKey('terminology'));
    expect([key(onTheme.previous), key(onTheme.next)]).toEqual(['basics', 'terminology']);
  });
});

describe('v2 extra sections (041)', () => {
  it('lists Everyone first in People, only when People has a section', () => {
    const people = EVENT_SECTIONS.filter((s) => s.area === 'people');
    const withPeople = v2Sections(EVENT_SECTIONS.filter((s) => s.key === 'basics' || s.area === 'people'));
    expect(withPeople.find((s) => s.area === 'people')!.key).toBe('everyone');
    expect(people.length).toBeGreaterThan(0);
    expect(v2Sections(EVENT_SECTIONS.filter((s) => s.key === 'basics')).some((s) => s.key === 'everyone')).toBe(false);
  });
});

describe('Team & access entry (042)', () => {
  it('is last in People, and only when Participants is available', () => {
    const people = v2Sections(EVENT_SECTIONS.filter((s) => s.area === 'people'));
    expect(people[people.length - 1].key).toBe('team-access');
    const noPlanner = v2Sections(EVENT_SECTIONS.filter((s) => s.area === 'people' && s.key !== 'planner-people'));
    expect(noPlanner.some((s) => s.key === 'team-access')).toBe(false);
  });
});
