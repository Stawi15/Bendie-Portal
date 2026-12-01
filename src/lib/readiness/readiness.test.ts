import { describe, expect, it } from 'vitest';
import { evaluateReadiness, runRule, summarize } from './evaluate';
import { RULES } from './rules';
import type { ReadinessData, ReadinessRule } from './types';
import type { EventRow } from '../eventColumns';
import type { AgendaSession } from '../agenda';

const iso = (local: string) => new Date(local).toISOString();

const event = (over: Partial<EventRow> = {}): EventRow =>
  ({
    id: 'ev1',
    name: 'Summit',
    starts_at: iso('2027-03-10T00:00'),
    ends_at: iso('2027-03-11T00:00'),
    timezone: 'Africa/Nairobi',
    status: 'draft',
    description: 'd',
    location: 'Nairobi',
    hero_title: 'h',
    hero_image_url: 'x',
    theme_primary: '#000',
    portal_setup_modules: null,
    planner_provisioning_status: 'not_required',
    planner_provisioning_last_attempted_at: null,
    created_at: iso('2026-11-01T00:00'),
    ...over,
  }) as unknown as EventRow;

const session = (id: string, from: string, to: string, over: Partial<AgendaSession> = {}): AgendaSession => ({
  id,
  title: id,
  description: null,
  starts_at: iso(`2027-03-10T${from}`),
  ends_at: iso(`2027-03-10T${to}`),
  location: 'Hall A',
  block_type: 'session',
  audience: 'everyone',
  facilitator_id: 'sp1',
  accent_color: null,
  display_order: 0,
  breakout_mode: 'attendee_choice',
  ...over,
});

const data = (over: Partial<ReadinessData> = {}): ReadinessData => ({
  event: event(),
  counts: Object.fromEntries(['facilitators', 'agenda_sessions', 'emergency_contacts', 'faqs', 'activities', 'excursions', 'expo_spaces', 'news_items', 'event_interest_options', 'support_contacts', 'games', 'event_members', 'attendee_travel_details', 'posts', 'event_photos', 'event_push_notifications'].map((t) => [t, 3])),
  members: [{ role: 'attendee', hasEmail: true }],
  sessions: [session('s1', '09:00', '10:00')],
  speakers: [{ id: 'sp1', hasBio: true, hasPhoto: true }],
  interestRows: [],
  now: new Date('2026-12-01T10:00:00Z'),
  ...over,
});

const result = (d: ReadinessData, id: string) => evaluateReadiness(d).results.find((r) => r.id === id);

describe('headline and counts', () => {
  it('a complete event is Ready with nothing blocking', () => {
    const rep = evaluateReadiness(data());
    expect(rep.headline).toBe('ready');
    expect(rep.next).toBeNull();
    expect(rep.areas.every((a) => a.blocking === 0 && a.warnings === 0)).toBe(true);
  });
  it('any blocking issue makes it Not ready, and What’s next is that issue', () => {
    const rep = evaluateReadiness(data({ event: event({ timezone: null }) }));
    expect(rep.headline).toBe('not_ready');
    expect(rep.next?.id).toBe('event.basics');
    expect(rep.next?.detail).toBe('Missing: time zone');
  });
  it('warnings only: Ready with warnings', () => {
    const rep = evaluateReadiness(data({ members: [{ role: 'attendee', hasEmail: false }] }));
    expect(rep.headline).toBe('ready_with_warnings');
    expect(rep.next?.id).toBe('attendees.email');
  });
  it('recommended items never change the headline; What’s next falls back to them', () => {
    const rep = evaluateReadiness(data({ speakers: [{ id: 'sp1', hasBio: false, hasPhoto: true }] }));
    expect(rep.headline).toBe('ready');
    expect(rep.next?.id).toBe('speakers.profiles');
  });
  it('summarize gives the headline and counts', () => {
    expect(summarize(evaluateReadiness(data({ event: event({ name: '' }) })))).toEqual({ eventId: 'ev1', headline: 'not_ready', blocking: 1, warnings: 0 });
  });
});

describe('rules', () => {
  it('app users: any app role counts (staff-only events pass); admin alone does not', () => {
    expect(result(data({ members: [{ role: 'staff', hasEmail: true }] }), 'attendees.has_access')?.status).toBe('done');
    expect(result(data({ members: [{ role: 'admin', hasEmail: true }] }), 'attendees.has_access')?.status).toBe('issue');
    expect(result(data({ members: null }), 'attendees.has_access')?.status).toBe('not_available');
  });
  it('emails: unknown profiles are not counted as missing', () => {
    expect(result(data({ members: [{ role: 'attendee', hasEmail: null }] }), 'attendees.email')?.status).toBe('not_available');
    const r = result(data({ members: [{ role: 'attendee', hasEmail: false }, { role: 'staff', hasEmail: true }] }), 'attendees.email');
    expect(r).toMatchObject({ status: 'issue', count: 1, total: 2, title: '1 member without an email' });
  });
  it('overlaps use the Agenda conflict rules (location, speaker, outside dates)', () => {
    const d = data({
      sessions: [
        session('a', '09:00', '10:00'),
        session('b', '09:30', '10:30'),
        session('c', '10:30', '11:00', { location: 'Hall B', facilitator_id: 'sp9' }),
        session('late', '09:00', '10:00', { starts_at: iso('2027-03-13T09:00'), ends_at: iso('2027-03-13T10:00'), location: 'Garden', facilitator_id: null }),
      ],
    });
    const r = result(d, 'programme.overlaps');
    expect(r?.status).toBe('issue');
    expect(r?.recordIds?.sort()).toEqual(['a', 'b', 'late']);
    expect(r?.detail).toBe('2 sessions overlap in the same place or share a speaker; 1 session outside the event’s dates');
  });
  it('touching sessions are fine', () => {
    expect(result(data({ sessions: [session('a', '09:00', '10:00'), session('b', '10:00', '11:00')] }), 'programme.overlaps')?.status).toBe('done');
  });
  it('sessions without a speaker count only talks (type session)', () => {
    const d = data({ sessions: [session('a', '09:00', '10:00', { facilitator_id: null }), session('m', '12:00', '13:00', { block_type: 'meal', facilitator_id: null, location: 'Garden' })] });
    expect(result(d, 'programme.speakers_on_sessions')).toMatchObject({ status: 'issue', count: 1, total: 1, recordIds: ['a'] });
  });
  it('speaker profiles report bio and photo counts', () => {
    const d = data({ speakers: [{ id: 'a', hasBio: false, hasPhoto: true }, { id: 'b', hasBio: false, hasPhoto: false }, { id: 'c', hasBio: true, hasPhoto: true }] });
    expect(result(d, 'speakers.profiles')).toMatchObject({ status: 'issue', count: 2, total: 3, detail: '2 without a bio, 1 without a photo' });
  });
  it('choice questions without options', () => {
    const d = data({
      interestRows: [
        { question_key: 'q1', question_type: 'multi_select', option_key: null },
        { question_key: 'q2', question_type: 'single_select', option_key: 'a' },
        { question_key: 'q3', question_type: 'long_text', option_key: null },
      ],
    });
    expect(result(d, 'networking.select_options')).toMatchObject({ status: 'issue', count: 1, total: 2 });
  });
  it('time zone other than the app’s is a warning', () => {
    expect(result(data({ event: event({ timezone: 'Europe/London' }) }), 'event.app_timezone')).toMatchObject({ status: 'issue', title: 'Time zone is Europe/London' });
  });
  it('module rules: not chosen = optional, chosen = recommended, hidden = left out', () => {
    const d = data({ event: event({ portal_setup_modules: ['faqs'] }), counts: { ...data().counts, faqs: 0 } });
    const rep = evaluateReadiness(d);
    expect(rep.results.find((r) => r.id === 'content.faqs')).toMatchObject({ severity: 'recommended', status: 'issue', detail: 'No FAQs yet' });
    expect(rep.results.find((r) => r.id === 'content.hero')?.severity).toBe('recommended');
    expect(rep.results.find((r) => r.id === 'content.expo')).toBeUndefined();
  });
  it('a refused count is not available, never missing', () => {
    expect(result(data({ counts: { ...data().counts, emergency_contacts: null } }), 'content.emergency')?.status).toBe('not_available');
  });
  it('Planner: provisioning states and coverage counts', () => {
    expect(result(data({ event: event({ planner_provisioning_status: 'failed' }) }), 'planner.provisioned')).toMatchObject({ status: 'issue', title: 'Planner setup failed' });
    const ok = event({ planner_provisioning_status: 'succeeded' });
    const counts = { peopleTotal: 40, flightsCovered: 28, hotelsCovered: 40, groundTransportAssigned: null, tasksTotal: 0, tasksOutstanding: 0, checklistTotal: 0, checklistUnsourced: 0, vendorsTotal: 0, vendorsNotOnSite: 0, productionTotal: 0 };
    const rep = evaluateReadiness(data({ event: ok, planner: counts }));
    expect(rep.results.find((r) => r.id === 'planner.flights')).toMatchObject({ status: 'issue', count: 12, title: '12 of 40 participants have no flight' });
    expect(rep.results.find((r) => r.id === 'planner.hotels')?.status).toBe('done');
    expect(rep.results.find((r) => r.id === 'planner.transport')?.status).toBe('not_available');
    expect(evaluateReadiness(data({ event: ok })).results.find((r) => r.id === 'planner.flights')?.detail).toBe('Shown on the event Overview');
    expect(evaluateReadiness(data()).results.some((r) => r.id.startsWith('planner.'))).toBe(false);
  });
});

describe('review fixes', () => {
  const ok = event({ planner_provisioning_status: 'succeeded' });
  const base = { peopleTotal: 2, flightsCovered: 2, hotelsCovered: 2, groundTransportAssigned: 2, tasksTotal: 5, tasksOutstanding: 2, checklistTotal: 0, checklistUnsourced: 0, vendorsTotal: 3, vendorsNotOnSite: 0, productionTotal: 0 };
  it('Planner reminders from today’s Dashboard: tasks, checklist, vendors, production', () => {
    const rep = evaluateReadiness(data({ event: ok, planner: base }));
    const by = (id: string) => rep.results.find((r) => r.id === id);
    expect(by('planner.tasks')).toMatchObject({ status: 'issue', count: 2, total: 5, title: '2 tasks not yet completed' });
    expect(by('planner.checklist')?.status).toBe('not_applicable');
    expect(by('planner.vendors')).toMatchObject({ status: 'done', detail: 'Every vendor item on site' });
    expect(by('planner.production')).toMatchObject({ status: 'issue', title: 'No production sessions yet', area: 'programme' });
    expect(by('planner.tasks')?.fix).toEqual({ section: 'planner-tasks' });
  });
  it('networking content says networking questions', () => {
    const d = data({ event: event({ portal_setup_modules: ['networking'] }), counts: { ...data().counts, event_interest_options: 0 } });
    expect(result(d, 'content.networking')?.detail).toBe('No networking questions yet');
  });
});

describe('isolation', () => {
  it('a rule that throws shows Couldn’t check and the rest still runs', () => {
    const boom: ReadinessRule = { id: 'x.boom', area: 'setup', product: 'both', title: 'Boom', why: 'w', fix: null, severity: 'blocking', check: () => { throw new Error('x'); } };
    const rep = evaluateReadiness(data(), [boom, ...RULES]);
    expect(rep.results[0]).toMatchObject({ id: 'x.boom', status: 'error' });
    expect(rep.headline).toBe('ready');
    expect(runRule(boom, data())?.detail).toBe('Couldn’t check this right now.');
  });
  it('rule ids are unique', () => {
    const ids = RULES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
