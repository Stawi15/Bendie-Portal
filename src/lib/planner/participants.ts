/**
 * Feature 044a — Participants table (pure). Travel gaps read today's per-participant
 * logistics summary (the Participants page's own aggregate fetch): a flight label of
 * "Missing" or no record means no flight; no hotel label means no booking (today's page
 * shows that as "Missing" too); no transport label means unassigned.
 */

/** Portal UX continuation (016) — one flight/hotel/ground-transport indicator per participant, built from one aggregate fetch each (never per-row). Moved here from the retired PlannerPeopleList (071). */
export type ParticipantLogisticsInfo = { flightsLabel: string; hotelLabel: string | null; transportLabel: string | null };

export type ParticipantFilter = 'all' | 'no_flight' | 'no_hotel' | 'no_transport';

export function participantTravelGaps(info: ParticipantLogisticsInfo | undefined | null): { flight: boolean; hotel: boolean; transport: boolean } {
  return {
    flight: !info?.flightsLabel || info.flightsLabel === 'Missing',
    hotel: !info?.hotelLabel,
    transport: !info?.transportLabel,
  };
}

type Searchable = { fullName: string; title: string | null; email: string | null; phone: string | null };

export function matchesParticipant(p: Searchable, search: string, filter: ParticipantFilter, info: ParticipantLogisticsInfo | undefined): boolean {
  const q = search.trim().toLowerCase();
  if (q && !`${p.title ?? ''} ${p.fullName} ${p.email ?? ''} ${p.phone ?? ''}`.toLowerCase().includes(q)) return false;
  const gaps = participantTravelGaps(info);
  if (filter === 'no_flight') return gaps.flight;
  if (filter === 'no_hotel') return gaps.hotel;
  if (filter === 'no_transport') return gaps.transport;
  return true;
}

type FlightLike = { passengerId: number; flightType: string | null };
type HotelLike = { passengerId: number; hotelName: string | null; accommodationRequired: boolean };
type MovementLike = { vehicles?: { vehicleType: string | null; vehicleNo: number | null; assignments?: { passengerId: number }[] }[] };

/**
 * Per-participant travel summary from the three logistics lists (one aggregate fetch each,
 * never per row). Shared by the Participants page and Copilot analysis (067b).
 */
export function buildParticipantLogistics(flights: FlightLike[], hotels: HotelLike[], movements: MovementLike[]): Map<number, ParticipantLogisticsInfo> {
  const map = new Map<number, ParticipantLogisticsInfo>();
  const ensure = (id: number) => {
    if (!map.has(id)) map.set(id, { flightsLabel: 'Missing', hotelLabel: null, transportLabel: null });
    return map.get(id)!;
  };

  const flightsByPassenger = new Map<number, Set<string>>();
  for (const f of flights) {
    if (!flightsByPassenger.has(f.passengerId)) flightsByPassenger.set(f.passengerId, new Set());
    flightsByPassenger.get(f.passengerId)!.add((f.flightType ?? '').toLowerCase());
  }
  for (const [passengerId, legs] of flightsByPassenger) {
    const hasArrival = legs.has('arrival');
    const hasDeparture = legs.has('departure');
    ensure(passengerId).flightsLabel = hasArrival && hasDeparture ? 'Arrival + Departure' : hasArrival ? 'Arrival only' : hasDeparture ? 'Departure only' : 'On file';
  }

  for (const h of hotels) {
    if (h.accommodationRequired === false) continue; // explicitly not needed — not a gap
    ensure(h.passengerId).hotelLabel = h.hotelName || 'Booked';
  }

  for (const m of movements) {
    for (const v of m.vehicles ?? []) {
      for (const a of v.assignments ?? []) {
        ensure(a.passengerId).transportLabel = [v.vehicleType, v.vehicleNo != null ? `#${v.vehicleNo}` : null].filter(Boolean).join(' ') || 'Assigned';
      }
    }
  }
  return map;
}

/** The three logistics lists as returned by their routes; a failed list counts as empty (optional view). */
export async function fetchLogisticsLists(eventId: string, init?: RequestInit): Promise<{ flights: FlightLike[]; hotels: HotelLike[]; movements: MovementLike[]; failed: boolean }> {
  const base = `/api/events/${eventId}`;
  const [flightsR, hotelsR, movementsR] = await Promise.allSettled([
    fetch(`${base}/planner-logistics/flights`, init).then((r) => r.json()),
    fetch(`${base}/planner-logistics/hotels`, init).then((r) => r.json()),
    fetch(`${base}/planner-logistics/ground-transport/movements`, init).then((r) => r.json()),
  ]);
  const list = <T,>(r: PromiseSettledResult<Record<string, unknown>>, key: string): T[] | null => (r.status === 'fulfilled' && Array.isArray(r.value?.[key]) ? (r.value[key] as T[]) : null);
  const flights = list<FlightLike>(flightsR, 'flights');
  const hotels = list<HotelLike>(hotelsR, 'bookings');
  const movements = list<MovementLike>(movementsR, 'movements');
  return { flights: flights ?? [], hotels: hotels ?? [], movements: movements ?? [], failed: !flights || !hotels || !movements };
}
