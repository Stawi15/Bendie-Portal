import { describe, expect, it } from 'vitest';
import { exportFileName, safeCell, sanitizeTable, toCsv } from './table';
import { attendeesTable, sessionsTable, speakersTable, travelTable } from './lists';

describe('export (048c)', () => {
  it('neutralises spreadsheet formulas but keeps numbers', () => {
    expect(safeCell('=HYPERLINK("x")')).toBe(`'=HYPERLINK("x")`);
    expect(safeCell('+254 700')).toBe(`'+254 700`);
    expect(safeCell('@evil')).toBe(`'@evil`);
    expect(safeCell('-cmd')).toBe(`'-cmd`);
    expect(safeCell('-5')).toBe('-5');
    expect(safeCell('12.5')).toBe('12.5');
    expect(safeCell('Ann')).toBe('Ann');
    expect(safeCell(null)).toBe('');
    expect(sanitizeTable({ headers: ['=A'], rows: [['=1+1']] })).toEqual({ headers: [`'=A`], rows: [[`'=1+1`]] });
  });

  it('names files after the event, the list and the day', () => {
    expect(exportFileName('Studio Test Summit 2027', 'Speakers', new Date(2026, 11, 3))).toBe('studio-test-summit-2027-speakers-2026-12-03');
    expect(exportFileName('', 'Travel', new Date(2026, 0, 5))).toBe('event-travel-2026-01-05');
  });

  it('attendees: contact columns only when the app returned contacts', () => {
    const base = { role: 'attendee', onboarding_status: 'pending', created_at: '2026-12-01T10:00:00Z' };
    const without = attendeesTable([{ ...base, profiles: { full_name: 'Ann', email: null, phone: null, job_title: null, contact_loaded: false } }]);
    expect(without.headers).not.toContain('Email');
    const withC = attendeesTable([{ ...base, player_number: 7, profiles: { full_name: 'Ann', email: 'a@x.co', phone: '1', job_title: 'CEO', contact_loaded: true } }]);
    expect(withC.headers.slice(0, 3)).toEqual(['Name', 'Email', 'Phone']);
    expect(withC.rows[0]).toEqual(['Ann', 'a@x.co', '1', 'CEO', 'Attendee', 'Pending', '7', '2026-12-01']);
  });

  it('sessions: sorted by start, speakers in their order, breakout only for sessions with rooms', () => {
    const names = new Map([['f1', 'Joy'], ['f2', 'Ken']]);
    const t = sessionsTable(
      [
        { id: 'b', title: 'B', description: null, starts_at: '2027-01-01T10:00:00', ends_at: '2027-01-01T11:00:00', location: 'Hall', block_type: 'talk', audience: 'everyone', breakout_mode: 'attendee_choice', facilitator_id: null, agenda_session_speakers: [{ facilitator_id: 'f2', display_order: 2 }, { facilitator_id: 'f1', display_order: 1 }] },
        { id: 'a', title: 'A', description: 'x', starts_at: '2027-01-01T09:00:00', ends_at: '2027-01-01T09:30:00', location: null, block_type: null, audience: 'everyone', breakout_mode: 'organizer_assigns', facilitator_id: 'f1' },
      ],
      names,
      new Set(['a'])
    );
    expect(t.rows.map((r) => r[0])).toEqual(['A', 'B']);
    expect(t.rows[0][1]).toBe('2027-01-01 09:00');
    expect(t.rows[0][6]).toBe('Organiser assigns');
    expect(t.rows[1][6]).toBe('');
    expect(t.rows[1][7]).toBe('Joy; Ken');
  });

  it('speakers and travel', () => {
    const s = speakersTable([{ full_name: 'Joy', email: 'j@x.co', job_title: null, organization: 'Acme', role_type: 'keynote', facilitator_group: null, expertise: null, linkedin_url: null, bio: 'Hi', claim_status: 'claimed' }]);
    expect(s.rows[0]).toEqual(['Joy', 'j@x.co', '', 'Acme', 'Keynote', '', '', '', 'Hi', 'Claimed']);
    const t = travelTable(
      [
        { user_id: 'u2', type: 'flight', title: 'KQ 100', date: '2027-01-02', boarding_time: null, travel_time: null, route: null, origin: 'NBO', destination: 'MBA', pickup_vehicle: null, pickup_location: null, source_planner_key: 'k' },
        { user_id: 'u1', type: 'transfer', title: null, date: '2027-01-01', boarding_time: null, travel_time: null, route: null, origin: null, destination: null, pickup_vehicle: 'Van 1', pickup_location: 'Airport', source_planner_key: null },
      ],
      new Map([['u1', 'Ann'], ['u2', 'Ben']])
    );
    expect(t.rows.map((r) => r[0])).toEqual(['Ann', 'Ben']);
    expect(t.rows[1][11]).toBe('Yes');
  });

  it('CSV starts with a UTF-8 byte-order mark and keeps accents', () => {
    const csv = toCsv({ headers: ['Name'], rows: [['Zoë Wanjirũ']] });
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1).split(/\r?\n/)).toEqual(['Name', 'Zoë Wanjirũ']);
  });
});
