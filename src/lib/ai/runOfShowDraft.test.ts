import { describe, expect, it } from 'vitest';
import { checkRunOfShowDraft, dropExistingProduction, rosDraftPrompt, rosGroundingText } from './runOfShowDraft';

const PROG = [
  { title: 'Opening keynote', date: '2026-11-26', startTime: '09:00', endTime: '09:45', roomName: 'Hall A', trackName: 'Main', speakers: 'Leila Test', itemType: 'Keynote' },
  { title: 'Panel', date: '2026-11-26', startTime: '10:00', endTime: '11:00', roomName: 'Hall A', trackName: 'Main', speakers: 'Tom Test; Maya Test', itemType: 'Panel' },
];
const r = (sessionTitle: string, startTime: string, endTime: string, extra: Record<string, string> = {}) => ({ sessionTitle, sessionDate: '2026-11-26', startTime, endTime, roomName: 'Hall A', ...extra });

describe('057b run-of-show draft', () => {
  it('passes one row per session plus a clean soundcheck', () => {
    const rows = [r('Soundcheck: Opening keynote', '08:30', '09:00', { taskType: 'Preparation' }), r('Opening keynote', '09:00', '09:45'), r('Panel', '10:00', '11:00')];
    expect(checkRunOfShowDraft(rows, { programme: PROG, existing: [] })).toEqual([]);
  });

  it('flags off-programme days, wrong order, prep clashes and missing sessions', () => {
    const w = checkRunOfShowDraft(
      [r('Opening keynote', '09:00', '08:00'), r('Soundcheck: Panel', '09:30', '10:00', { taskType: 'Preparation' }), { ...r('Extra', '12:00', '13:00'), sessionDate: '2026-11-30' }],
      { programme: PROG, existing: [] }
    );
    expect(w).toContain('“Opening keynote” ends before it starts.');
    expect(w).toContain('“Soundcheck: Panel” overlaps “Opening keynote” in Hall A at 09:00 on 26 Nov.');
    expect(w).toContain('“Extra” is on 30 Nov, which isn’t a programme day.');
    expect(w).toContain('“Panel” (26 Nov) has no production row.');
  });

  it('counts existing production rows as covering a session, and drops repeats', () => {
    const existing = [{ sessionTitle: 'Panel', sessionDate: '2026-11-26', startTime: '10:00' }];
    expect(checkRunOfShowDraft([r('Opening keynote', '09:00', '09:45')], { programme: PROG, existing })).toEqual([]);
    const out = dropExistingProduction([r('panel ', '10:00', '11:00'), r('Opening keynote', '09:00', '09:45')], existing);
    expect(out.dropped).toBe(1);
  });

  it('grounds on the programme and keeps instructions as data', () => {
    const t = rosGroundingText({ eventName: 'tester', programme: PROG, existing: [], instructions: 'Soundcheck before keynotes' });
    expect(t).toMatch(/- 2026-11-26 09:00–09:45 Opening keynote \(Keynote\) \| room: Hall A \| track: Main \| speakers: Leila Test/);
    expect(t).toMatch(/<<<INSTRUCTIONS\nSoundcheck before keynotes\nINSTRUCTIONS>>>/);
    expect(rosDraftPrompt()).toMatch(/attendees never see it/);
    expect(rosDraftPrompt()).toMatch(/Never invent people/);
  });
});
