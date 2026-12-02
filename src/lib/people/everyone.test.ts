import { describe, expect, it } from 'vitest';
import { buildEveryone, isLinked, matchesPerson, travelByPassenger, type EveryoneMember, type EveryoneParticipant } from './everyone';

const member = (id: string, email: string | null, extra: Partial<EveryoneMember> = {}): EveryoneMember => ({
  user_id: id, role: 'attendee', onboarding_status: 'completed', full_name: `M ${id}`, avatar_url: null, job_title: null, email, phone: null, ...extra,
});
const participant = (id: number, email: string | null, name = `P ${id}`): EveryoneParticipant => ({ id, fullName: name, title: null, email, phone: null });
const logistics = {
  flights: [{ passengerId: 1, flightType: 'Arrival' }, { passengerId: 1, flightType: 'departure' }, { passengerId: 2, flightType: 'arrival' }],
  hotels: [{ passengerId: 1, hotelName: 'Serena', accommodationRequired: true }, { passengerId: 3, hotelName: null, accommodationRequired: false }],
  movements: [{ vehicles: [{ vehicleType: 'Van', vehicleNo: 2, assignments: [{ passengerId: 2 }] }] }],
};

describe('buildEveryone (041)', () => {
  it('joins only on exact email, ignoring case and spaces', () => {
    const people = buildEveryone([member('a', ' Amina@Example.com '), member('b', 'b@example.com')], [participant(1, 'amina@example.com'), participant(2, 'bee@example.com')], logistics);
    expect(people).toHaveLength(3);
    const amina = people.find((p) => p.id === 'm:a')!;
    expect(isLinked(amina)).toBe(true);
    expect(amina.travel).toMatchObject({ flights: 'both', hotel: 'booked', hotelName: 'Serena' });
    expect(people.find((p) => p.id === 'm:b')!.participant).toBeNull();
    expect(people.find((p) => p.id === 'p:2')).toMatchObject({ member: null, travel: { flights: 'arrival', transport: 'Van #2' } });
  });
  it('never links without an email, and links a participant to one person only', () => {
    const people = buildEveryone([member('a', null), member('b', 'x@e.com'), member('c', 'X@E.com')], [participant(1, null), participant(2, 'x@e.com')], null);
    expect(people.find((p) => p.id === 'm:a')!.participant).toBeNull();
    expect(people.filter((p) => p.participant?.passengerId === 2)).toHaveLength(1);
    expect(people.find((p) => p.id === 'm:c')!.sharesEmailWith).toBe('M b');
    expect(people.find((p) => p.id === 'p:1')).toBeTruthy();
    expect(people.find((p) => p.id === 'm:b')!.travel).toBeNull(); // no travel read → unknown, not "No flight"
  });
  it('no Planner data → app rows only, no travel', () => {
    const people = buildEveryone([member('a', 'a@e.com')], null, null);
    expect(people).toHaveLength(1);
    expect(people[0].travel).toBeNull();
  });
  it('hotel not needed vs none', () => {
    const t = travelByPassenger(logistics);
    expect(t.get(3)!.hotel).toBe('not_needed');
    expect(t.get(2)!.hotel).toBe('none');
  });
  it('filters and search', () => {
    const people = buildEveryone([member('a', 'amina@e.com', { full_name: 'Amina Otieno' })], [participant(1, 'amina@e.com'), participant(5, null, 'VIP Guest')], { flights: [], hotels: [], movements: [] });
    const names = (f: Parameters<typeof matchesPerson>[2], q = '') => people.filter((p) => matchesPerson(p, q, f)).map((p) => p.name);
    expect(names('both')).toEqual(['Amina Otieno']);
    expect(names('not_linked')).toEqual(['VIP Guest']);
    expect(names('no_flight')).toEqual(['Amina Otieno', 'VIP Guest']);
    expect(names('all', 'vip')).toEqual(['VIP Guest']);
  });
});
