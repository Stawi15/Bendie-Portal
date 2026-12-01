import { describe, expect, it } from 'vitest';
import {
  applyAgendaFilters,
  dayGroups,
  effectiveDay,
  findConflicts,
  leadSpeakerId,
  matchesSessionSearch,
  nextSessionForm,
  parseAgendaCsvRow,
  refineAgendaCsv,
  saveSession,
  sessionSpeakerIds,
  toConflictInput,
  validateSessionForm,
  validateSessionRooms,
  EMPTY_SESSION_FORM,
  NO_AGENDA_FILTERS,
  type AgendaSession,
  type ConflictInput,
} from './agenda';
import type { SupabaseClient } from '@supabase/supabase-js';

const iso = (local: string) => new Date(local).toISOString();

const session = (over: Partial<AgendaSession> & { id: string }): AgendaSession => ({
  title: over.id,
  description: null,
  starts_at: iso('2027-03-10T09:00'),
  ends_at: iso('2027-03-10T10:00'),
  location: null,
  block_type: 'session',
  audience: 'everyone',
  facilitator_id: null,
  accent_color: null,
  display_order: 0,
  breakout_mode: 'attendee_choice',
  ...over,
});

const c = (id: string, from: string, to: string, location: string | null = null, speakerIds: string[] = []): ConflictInput => ({
  id,
  starts_at: iso(`2027-03-10T${from}`),
  ends_at: iso(`2027-03-10T${to}`),
  location,
  speakerIds,
});

describe('session form rules (today’s messages)', () => {
  it('validates title and times', () => {
    expect(validateSessionForm(EMPTY_SESSION_FORM)).toEqual({
      title: 'Give the session a title.',
      starts_at: 'Choose when the session starts.',
      ends_at: 'Choose when the session ends.',
    });
    expect(
      validateSessionForm({ ...EMPTY_SESSION_FORM, title: 'x', starts_at: '2027-03-10T10:00', ends_at: '2027-03-10T10:00' })
    ).toEqual({ ends_at: 'The end must be after the start.' });
    expect(
      validateSessionForm({ ...EMPTY_SESSION_FORM, title: 'x', starts_at: '2027-03-10T10:00', ends_at: '2027-03-10T11:00' })
    ).toEqual({});
  });
  it('requires a room for a breakout', () => {
    expect(validateSessionRooms(true, [])).toMatch(/at least one room/);
    expect(validateSessionRooms(false, [])).toBeNull();
  });
  it('Save & add another starts at the last end, same length, type and location', () => {
    const next = nextSessionForm({
      ...EMPTY_SESSION_FORM,
      title: 'A',
      description: 'd',
      starts_at: '2027-03-10T09:00',
      ends_at: '2027-03-10T09:45',
      block_type: 'meal',
      location: 'Hall',
      audience: 'vip',
    });
    expect(next).toEqual({
      ...EMPTY_SESSION_FORM,
      starts_at: '2027-03-10T09:45',
      ends_at: '2027-03-10T10:30',
      block_type: 'meal',
      location: 'Hall',
    });
  });
  it('lead speaker falls back to the first link; speaker ids are lead first, unique', () => {
    const s = session({
      id: 's',
      agenda_session_speakers: [
        { facilitator_id: 'b', display_order: 1 },
        { facilitator_id: 'a', display_order: 0 },
      ],
    });
    expect(leadSpeakerId(s)).toBe('a');
    expect(sessionSpeakerIds({ ...s, facilitator_id: 'b' })).toEqual(['b', 'a']);
  });
});

describe('search, filters and days', () => {
  const names: Record<string, string> = { a: 'Amina Otieno', b: 'Ben' };
  const s = session({ id: 's1', title: 'Keynote', location: 'Main Hall', facilitator_id: 'a' });
  it('matches title, location and the given speakers', () => {
    expect(matchesSessionSearch(s, 'keyn', (id) => names[id], [])).toBe(true);
    expect(matchesSessionSearch(s, 'main', (id) => names[id], [])).toBe(true);
    expect(matchesSessionSearch(s, 'amina', (id) => names[id], ['a'])).toBe(true);
    expect(matchesSessionSearch(s, 'amina', (id) => names[id], [])).toBe(false);
    expect(matchesSessionSearch(s, '  ', (id) => names[id], [])).toBe(true);
  });
  it('filters by type, format and conflicts', () => {
    const meal = session({ id: 'm', block_type: 'meal' });
    const all = [s, meal];
    expect(applyAgendaFilters(all, { ...NO_AGENDA_FILTERS, type: 'meal' }, () => false, () => false)).toEqual([meal]);
    expect(applyAgendaFilters(all, { ...NO_AGENDA_FILTERS, format: 'breakout' }, (x) => x.id === 's1', () => false)).toEqual([s]);
    expect(applyAgendaFilters(all, { ...NO_AGENDA_FILTERS, format: 'regular' }, (x) => x.id === 's1', () => false)).toEqual([meal]);
    expect(applyAgendaFilters(all, { ...NO_AGENDA_FILTERS, conflictsOnly: true }, () => false, (x) => x.id === 'm')).toEqual([meal]);
  });
  it('groups days in order and falls back to the first matching day', () => {
    const d2 = session({ id: 'd2', starts_at: iso('2027-03-11T09:00'), ends_at: iso('2027-03-11T10:00') });
    const groups = dayGroups([d2, s, s]);
    expect(groups.map((g) => [g.key, g.count])).toEqual([
      ['2027-03-10', 2],
      ['2027-03-11', 1],
    ]);
    expect(effectiveDay('2027-03-11', groups)).toBe('2027-03-11');
    expect(effectiveDay('2027-03-12', groups)).toBe('2027-03-10');
    expect(effectiveDay(null, [])).toBeNull();
  });
});

describe('findConflicts', () => {
  it('flags the same location at overlapping times on both sessions (case and spaces ignored)', () => {
    const m = findConflicts([c('a', '09:00', '10:00', 'Main Hall'), c('b', '09:30', '10:30', ' main hall ')], null);
    expect(m.get('a')).toEqual([{ kind: 'location', otherId: 'b', location: 'Main Hall' }]);
    expect(m.get('b')).toEqual([{ kind: 'location', otherId: 'a', location: 'main hall' }]);
  });
  it('does not flag touching sessions, empty locations or different locations', () => {
    const m = findConflicts(
      [
        c('a', '09:00', '10:00', 'Hall'),
        c('b', '10:00', '11:00', 'Hall'),
        c('c', '09:00', '10:00', null),
        c('d', '09:00', '10:00', '  '),
        c('e', '09:00', '10:00', 'Room 2'),
      ],
      null
    );
    expect(m.size).toBe(0);
  });
  it('flags a speaker on two overlapping sessions', () => {
    const m = findConflicts([c('a', '09:00', '10:00', 'A', ['sp1']), c('b', '09:15', '09:45', 'B', ['sp2', 'sp1'])], null);
    expect(m.get('a')).toEqual([{ kind: 'speaker', otherId: 'b', speakerId: 'sp1' }]);
    expect(m.get('b')).toEqual([{ kind: 'speaker', otherId: 'a', speakerId: 'sp1' }]);
  });
  it('counts the lead speaker and linked speakers', () => {
    const a = session({ id: 'a', facilitator_id: 'sp1' });
    const b = session({ id: 'b', agenda_session_speakers: [{ facilitator_id: 'sp1', display_order: 0 }] });
    const m = findConflicts([toConflictInput(a), toConflictInput(b)], null);
    expect(m.get('a')?.[0]).toMatchObject({ kind: 'speaker', otherId: 'b' });
  });
  it('flags sessions outside the event’s days; the last day counts as a whole day', () => {
    const event = { starts_at: iso('2027-03-10T00:00'), ends_at: iso('2027-03-11T00:00') };
    const late = { ...c('late', '09:00', '10:00'), starts_at: iso('2027-03-11T22:00'), ends_at: iso('2027-03-12T00:30') };
    const lastDay = { ...c('ok', '09:00', '10:00'), starts_at: iso('2027-03-11T22:00'), ends_at: iso('2027-03-11T23:30') };
    const early = { ...c('early', '09:00', '10:00'), starts_at: iso('2027-03-09T23:00'), ends_at: iso('2027-03-10T01:00') };
    const m = findConflicts([late, lastDay, early], event);
    expect(m.get('late')).toEqual([{ kind: 'outside_dates' }]);
    expect(m.get('early')).toEqual([{ kind: 'outside_dates' }]);
    expect(m.has('ok')).toBe(false);
    expect(findConflicts([late], { starts_at: null, ends_at: null }).size).toBe(0);
  });
  it('skips sessions with invalid times', () => {
    const bad = { ...c('bad', '10:00', '09:00', 'Hall') };
    const m = findConflicts([bad, c('a', '09:00', '11:00', 'Hall')], null);
    expect(m.size).toBe(0);
  });
  it('handles three-way overlaps', () => {
    const m = findConflicts([c('a', '09:00', '12:00', 'H'), c('b', '10:00', '11:00', 'H'), c('c', '10:30', '13:00', 'H')], null);
    expect(m.get('a')?.length).toBe(2);
    expect(m.get('b')?.length).toBe(2);
    expect(m.get('c')?.length).toBe(2);
  });
});

describe('spreadsheet import (moved unchanged)', () => {
  const speakers = [{ id: 'sp1', full_name: 'Jane Smith', email: 'jane@example.com' }];
  it('parses a row and matches speakers by name or email', () => {
    const r = parseAgendaCsvRow(
      { title: 'Keynote', starts_at: '2027-03-10 09:00', ends_at: '2027-03-10 10:00', speakers: 'jane@example.com' },
      1,
      speakers
    );
    expect(r.errors).toEqual([]);
    expect(r.data?.facilitator_ids).toEqual(['sp1']);
  });
  it('reports bad values', () => {
    const r = parseAgendaCsvRow(
      { title: '', starts_at: 'x', ends_at: '2027-03-10 10:00', block_type: 'party', accent_color: 'red', speakers: 'Nobody' },
      1,
      speakers
    );
    expect(r.data).toBeUndefined();
    expect(r.errors.join('|')).toMatch(/title is required.*starts_at.*block_type.*accent_color.*Nobody/);
  });
  it('rejects a repeated session that is not a breakout', () => {
    const row = { title: 'A', starts_at: '2027-03-10 09:00', ends_at: '2027-03-10 10:00' };
    const refined = refineAgendaCsv([parseAgendaCsvRow(row, 1, speakers), parseAgendaCsvRow(row, 2, speakers)]);
    expect(refined.every((r) => !r.data && /appears more than once/.test(r.errors.join()))).toBe(true);
  });
});

describe('saveSession keeps today’s order', () => {
  it('session → speaker links → rooms, with today’s payloads', async () => {
    const calls: string[] = [];
    const chain = (table: string) => {
      const b: Record<string, unknown> = {};
      const self = () => b;
      b.update = (p: unknown) => (calls.push(`${table}.update ${JSON.stringify(p)}`), b);
      b.insert = (p: unknown) => (calls.push(`${table}.insert ${JSON.stringify(p)}`), b);
      b.delete = () => (calls.push(`${table}.delete`), b);
      b.eq = self;
      b.in = self;
      b.select = self;
      b.single = () => Promise.resolve({ data: { id: 'new-id' }, error: null });
      b.then = (res: (v: unknown) => void) => res({ data: null, error: null });
      return b;
    };
    const client = {
      from: (t: string) => chain(t),
      rpc: (name: string, args: unknown) => {
        calls.push(`rpc ${name} ${JSON.stringify(args)}`);
        return Promise.resolve({ data: { ok: true, rooms: [], removed_assignments: 2 }, error: null });
      },
    } as unknown as SupabaseClient;
    const result = await saveSession(client, {
      eventId: 'ev',
      editingId: 's1',
      form: { ...EMPTY_SESSION_FORM, title: 'T', starts_at: '2027-03-10T09:00', ends_at: '2027-03-10T10:00' },
      speakers: [
        { key: 'k1', dbId: 'l1', facilitator_id: 'sp1', speaker_type: 'host' },
        { key: 'k2', dbId: null, facilitator_id: 'sp2', speaker_type: 'speaker' },
      ],
      originalSpeakerIds: new Set(['l1', 'l0']),
      rooms: [],
      mode: 'attendee_choice',
      hadRooms: true,
      displayOrder: 0,
      onWarning: () => {},
    });
    expect(result).toEqual({ ok: true, sessionId: 's1', removedPeople: 2 });
    expect(calls[0]).toMatch(/^agenda_sessions\.update .*"facilitator_id":"sp1".*"breakout_mode":"attendee_choice"/);
    expect(calls[1]).toBe('agenda_session_speakers.delete');
    expect(calls[2]).toBe('agenda_session_speakers.update {"speaker_type":"host","display_order":0}');
    expect(calls[3]).toMatch(/^agenda_session_speakers\.insert .*"facilitator_id":"sp2".*"display_order":1/);
    expect(calls[4]).toBe('rpc save_breakout_rooms {"p_session_id":"s1","p_rooms":[],"p_prune":true}');
  });
});
