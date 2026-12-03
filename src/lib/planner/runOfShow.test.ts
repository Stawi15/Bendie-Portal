import { describe, expect, it } from 'vitest';
import { buildRunOfShow, countEntries } from './runOfShow';

const a = (id: number, date: string, start: string, title: string, extra = {}) => ({ id, date, startTime: start, endTime: null, dayLabel: null, dayNumber: 1, title, subtitle: null, speakers: null, mc: null, roomName: 'Hall A', trackName: null, itemType: 'session', sortOrder: id, readOnly: false, ...extra });
const p = (id: number, date: string, start: string, title: string, extra = {}) => ({ id, sessionTitle: title, sessionDate: date, dayNumber: 1, startTime: `${start}:00`, endTime: null, taskType: 'AV', trackName: null, roomName: 'Hall A', isParallel: false, parentProductionId: null, sortOrder: id, notes: null, stageHandNotes: null, displayStatus: 'pending', status: 'pending', ...extra });

describe('run of show (046)', () => {
  const agenda = [a(1, '2026-11-27', '09:00', 'Keynote'), a(2, '2026-11-28', '08:00', 'Breakfast')];
  const production = [p(10, '2026-11-27', '08:30', 'Sound check'), p(11, '2026-11-27', '08:45', 'Mic team', { isParallel: true, parentProductionId: 10, notes: 'Spare batteries' })];
  it('one timeline per day, both layers in time order, never nested across layers', () => {
    const days = buildRunOfShow(agenda, production, 'both', '');
    expect(days.map((d) => d.date)).toEqual(['2026-11-27', '2026-11-28']);
    expect(days[0].entries.map((e) => e.key)).toEqual(['production:10', 'agenda:1']);
    expect(days[0].entries[0].children.map((e) => e.key)).toEqual(['production:11']);
    expect(days[0].entries[1].children).toEqual([]);
  });
  it('marks internal notes and filters by layer', () => {
    const days = buildRunOfShow(agenda, production, 'production', '');
    expect(days[0].entries[0].children[0].internal).toBe(true);
    expect(countEntries(days)).toBe(2);
    expect(countEntries(buildRunOfShow(agenda, production, 'agenda', ''))).toBe(2);
  });
  it('search keeps a parent when a child matches', () => {
    const days = buildRunOfShow(agenda, production, 'both', 'mic team');
    expect(days[0].entries.map((e) => e.key)).toEqual(['production:10']);
    expect(days[0].entries[0].children.map((e) => e.key)).toEqual(['production:11']);
  });
});
