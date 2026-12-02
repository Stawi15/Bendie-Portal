import { describe, expect, it } from 'vitest';
import { matchesParticipant, participantTravelGaps } from './participants';

const p = { fullName: 'Amina Otieno', title: 'Dr', email: 'amina@x.org', phone: '+254 700' };

describe('participants table (044a)', () => {
  it('reads travel gaps from today’s summary', () => {
    expect(participantTravelGaps(undefined)).toEqual({ flight: true, hotel: true, transport: true });
    expect(participantTravelGaps({ flightsLabel: 'Missing', hotelLabel: 'Serena', transportLabel: null })).toEqual({ flight: true, hotel: false, transport: true });
    expect(participantTravelGaps({ flightsLabel: 'Arrival only', hotelLabel: null, transportLabel: 'Van #2' })).toEqual({ flight: false, hotel: true, transport: false });
  });
  it('searches title, name, email and phone, and filters by gap', () => {
    expect(matchesParticipant(p, 'dr amina', 'all', undefined)).toBe(true);
    expect(matchesParticipant(p, '700', 'all', undefined)).toBe(true);
    expect(matchesParticipant(p, 'zz', 'all', undefined)).toBe(false);
    const booked = { flightsLabel: 'Arrival + Departure', hotelLabel: 'Serena', transportLabel: null };
    expect(matchesParticipant(p, '', 'no_flight', booked)).toBe(false);
    expect(matchesParticipant(p, '', 'no_transport', booked)).toBe(true);
  });
});
