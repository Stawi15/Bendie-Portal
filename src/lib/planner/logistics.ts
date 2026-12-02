/**
 * Feature 044d — Flights and Hotels tables (pure). Leg labels as today's list; filters
 * for what still needs doing; search by participant and the key reference.
 */

export function legLabel(flightType: string | null): 'Arrival' | 'Departure' | string {
  if (!flightType) return '—';
  const lower = flightType.toLowerCase();
  if (lower === 'arrival' || lower === 'inbound') return 'Arrival';
  if (lower === 'departure') return 'Departure';
  return flightType;
}

export type FlightFilter = 'all' | 'arrivals' | 'departures' | 'not_confirmed';
type FlightLike = { passengerName: string; flightType: string | null; flightCode: string | null; region: string | null; marked: boolean };

export function matchesFlight(f: FlightLike, search: string, filter: FlightFilter): boolean {
  const q = search.trim().toLowerCase();
  if (q && !`${f.passengerName} ${f.flightCode ?? ''} ${f.region ?? ''}`.toLowerCase().includes(q)) return false;
  if (filter === 'arrivals') return legLabel(f.flightType) === 'Arrival';
  if (filter === 'departures') return legLabel(f.flightType) === 'Departure';
  if (filter === 'not_confirmed') return !f.marked;
  return true;
}

export type HotelFilter = 'all' | 'needs_hotel' | 'not_required';
type HotelLike = { passengerName: string; hotelName: string | null; roomNumber: number | null; accommodationRequired: boolean };

/** Today's list shows "Pending" for a required stay with no hotel yet. */
export const needsHotel = (b: HotelLike) => b.accommodationRequired && !b.hotelName;

export function matchesHotel(b: HotelLike, search: string, filter: HotelFilter): boolean {
  const q = search.trim().toLowerCase();
  if (q && !`${b.passengerName} ${b.hotelName ?? ''} ${b.roomNumber ?? ''}`.toLowerCase().includes(q)) return false;
  if (filter === 'needs_hotel') return needsHotel(b);
  if (filter === 'not_required') return !b.accommodationRequired;
  return true;
}
