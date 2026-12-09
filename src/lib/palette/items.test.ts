import { describe, expect, it } from 'vitest';
import { EVENT_SECTIONS } from '@/lib/eventSectionMeta';
import { eventActions, eventDestinations, norm, pushRecent, rankItems, recentItems, score, unavailableNotes, ORG_DESTINATIONS, PLATFORM_DESTINATIONS, SHORTCUTS_ITEM, type EventSource } from './items';

const pick = (...keys: string[]) => EVENT_SECTIONS.filter((s) => keys.includes(s.key));
const src = (keys: string[], products: ('bendie' | 'planner')[] = ['bendie']): EventSource => ({
  eventId: 'e1',
  eventName: 'Summit',
  sections: pick(...keys),
  sectionHref: (s) => `/portal/events/e1/${s.key}`,
  products,
});

describe('command palette items (048d)', () => {
  it('scores label prefix above word start above anywhere above keyword', () => {
    expect(score('age', { label: 'Agenda' })).toBeGreaterThan(score('age', { label: 'Manage modules' }));
    expect(score('des', { label: 'Run of show' , keywords: ['description'] })).toBe(20);
    expect(score('show', { label: 'Run of show' })).toBe(60);
    expect(score('xyz', { label: 'Agenda' })).toBe(0);
    expect(norm('Zoë  ')).toBe('zoe');
  });

  it('lists only the event pages the sidebar lists, with Studio 2.0 names and merges', () => {
    const items = eventDestinations(src(['basics', 'hero', 'theme', 'agenda', 'planner-agenda', 'planner-production', 'planner-people']));
    const labels = items.map((i) => i.label);
    expect(labels).toContain('Event details');
    expect(labels).toContain('App appearance');
    expect(labels).not.toContain('Theme Colours');
    expect(labels).toContain('Run of show');
    expect(items.find((i) => i.label === 'Run of show')?.href).toBe('/portal/events/e1/run-of-show');
    expect(labels).not.toContain('Facilitators');
  });

  it('offers Add speaker / Add session only when those pages are available', () => {
    expect(eventActions(src(['agenda'])).map((a) => a.href)).toEqual(['/portal/events/e1/agenda?session=new']);
    expect(eventActions(src(['facilitators', 'agenda'])).map((a) => a.label)).toEqual(['Add speaker', 'Add session']);
  });

  it('explains a page this event does not have', () => {
    const notes = unavailableNotes(src(['agenda'], ['bendie']), 'flights');
    expect(notes.length).toBeGreaterThan(0);
    expect(notes[0]).toMatchObject({ note: true, label: 'Logistics (Bendie Planner)', hint: 'Bendie Planner isn’t enabled for this event' });
    expect(unavailableNotes(src(['agenda']), 'ag')).toEqual([]);
    expect(unavailableNotes(src(['agenda']), 'agenda')).toEqual([]);
  });

  it('ranks by group order, then score, keeping given order on ties', () => {
    const items = [...ORG_DESTINATIONS, SHORTCUTS_ITEM, ...recentItems([{ href: '/portal/teams', label: 'Teams', icon: 'groups' }])];
    const r = rankItems(items, 'te');
    expect(r[0]).toMatchObject({ group: 'Recent', label: 'Teams' });
    expect(r.map((i) => i.label)).toContain('Teams');
    expect(rankItems(items, '').length).toBe(items.length);
    expect(rankItems(items, 'keyb')[0].label).toBe('Keyboard shortcuts');
  });

  it('keeps the last 8 recent entries, newest first, without duplicates', () => {
    let list: { href: string; label: string; icon: string }[] = [];
    for (let i = 0; i < 10; i++) list = pushRecent(list, { href: `/p/${i}`, label: `P${i}`, icon: 'x' });
    list = pushRecent(list, { href: '/p/5', label: 'P5', icon: 'x' });
    expect(list.length).toBe(8);
    expect(list[0].href).toBe('/p/5');
    expect(list.filter((e) => e.href === '/p/5').length).toBe(1);
  });

  it('offers the platform tools under Go to, found by what they hold (064)', () => {
    expect(PLATFORM_DESTINATIONS.map((i) => [i.group, i.label, i.hint])).toEqual([
      ['Go to', 'Organisations', 'Platform'],
      ['Go to', 'Moderation', 'Platform'],
      ['Go to', 'Games library', 'Platform'],
      ['Go to', 'Bin', 'Platform'],
    ]);
    expect(rankItems(PLATFORM_DESTINATIONS, 'copilot')[0].label).toBe('Organisations');
    expect(rankItems(PLATFORM_DESTINATIONS, 'bingo')[0].label).toBe('Games library');
  });
});
