import { describe, expect, it } from 'vitest';
import { legLabel, matchesFlight, matchesHotel, needsHotel } from './logistics';

const f = { passengerName: 'Amina', flightType: 'Inbound', flightCode: 'KQ100', region: 'NBO', marked: false };
const h = { passengerName: 'Amina', hotelName: null, roomNumber: null, accommodationRequired: true };

describe('logistics tables (044d)', () => {
  it('leg labels as today', () => {
    expect(legLabel('inbound')).toBe('Arrival');
    expect(legLabel('Departure')).toBe('Departure');
    expect(legLabel(null)).toBe('—');
  });
  it('flight filters and search', () => {
    expect(matchesFlight(f, 'kq1', 'all')).toBe(true);
    expect(matchesFlight(f, '', 'arrivals')).toBe(true);
    expect(matchesFlight(f, '', 'departures')).toBe(false);
    expect(matchesFlight({ ...f, marked: true }, '', 'not_confirmed')).toBe(false);
  });
  it('hotel needs and filters', () => {
    expect(needsHotel(h)).toBe(true);
    expect(needsHotel({ ...h, hotelName: 'Serena' })).toBe(false);
    expect(matchesHotel({ ...h, accommodationRequired: false }, '', 'not_required')).toBe(true);
    expect(matchesHotel(h, 'serena', 'all')).toBe(false);
  });
});
