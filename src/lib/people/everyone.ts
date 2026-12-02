/**
 * Feature 041 — "Everyone" (pure). One row per person across the attendee app
 * (`event_members`) and Bendie Planner (participants), joined ONLY on an exact,
 * case-insensitive email match — today's "safe matching" rule
 * (`plannerParticipantMatching.ts`). No email, or no exact match, is shown as such
 * and never guessed.
 */

export type EveryoneMember = {
  user_id: string;
  role: string;
  onboarding_status: string | null;
  full_name: string | null;
  avatar_url: string | null;
  job_title: string | null;
  email: string | null;
  phone: string | null;
};

export type EveryoneParticipant = {
  id: number; // passenger id (the key travel uses)
  fullName: string;
  title: string | null;
  email: string | null;
  phone: string | null;
};

export type EveryoneLogistics = {
  flights: { passengerId: number; flightType: string | null }[];
  hotels: { passengerId: number; hotelName: string | null; accommodationRequired: boolean | null }[];
  movements: { vehicles?: { vehicleType: string | null; vehicleNo: number | null; assignments?: { passengerId: number }[] }[] }[];
};

export type FlightCoverage = 'both' | 'arrival' | 'departure' | 'on_file' | 'none';
export type HotelCoverage = 'booked' | 'not_needed' | 'none';
export type TravelSummary = { flights: FlightCoverage; hotel: HotelCoverage; hotelName: string | null; transport: string | null };

export type Person = {
  /** Stable row id: `m:<user_id>` for anyone in the app, else `p:<passenger id>`. */
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  avatarUrl: string | null;
  member: { userId: string; role: string; onboarding: string | null } | null;
  participant: { passengerId: number; title: string | null } | null;
  travel: TravelSummary | null;
  /** Another app person with the same email already links to that participant (a participant links once). */
  sharesEmailWith: string | null;
};

const norm = (e: string | null | undefined) => (e ?? '').trim().toLowerCase() || null;

export function travelByPassenger(l: EveryoneLogistics): Map<number, TravelSummary> {
  const map = new Map<number, TravelSummary>();
  const get = (id: number) => {
    let t = map.get(id);
    if (!t) map.set(id, (t = { flights: 'none', hotel: 'none', hotelName: null, transport: null }));
    return t;
  };
  const legs = new Map<number, Set<string>>();
  for (const f of l.flights) {
    if (!legs.has(f.passengerId)) legs.set(f.passengerId, new Set());
    legs.get(f.passengerId)!.add((f.flightType ?? '').toLowerCase());
  }
  for (const [id, s] of legs) {
    const a = s.has('arrival');
    const d = s.has('departure');
    get(id).flights = a && d ? 'both' : a ? 'arrival' : d ? 'departure' : 'on_file';
  }
  for (const h of l.hotels) {
    const t = get(h.passengerId);
    if (h.accommodationRequired === false) {
      if (t.hotel === 'none') t.hotel = 'not_needed';
      continue;
    }
    t.hotel = 'booked';
    t.hotelName = h.hotelName || t.hotelName;
  }
  for (const m of l.movements)
    for (const v of m.vehicles ?? [])
      for (const a of v.assignments ?? [])
        get(a.passengerId).transport = [v.vehicleType, v.vehicleNo != null ? `#${v.vehicleNo}` : null].filter(Boolean).join(' ') || 'Assigned';
  return map;
}

/** `participants`/`logistics` null = no Planner data (not on the event, or not readable). */
export function buildEveryone(members: EveryoneMember[], participants: EveryoneParticipant[] | null, logistics: EveryoneLogistics | null): Person[] {
  const travel = logistics ? travelByPassenger(logistics) : new Map<number, TravelSummary>();
  const emptyTravel: TravelSummary = { flights: 'none', hotel: 'none', hotelName: null, transport: null };
  const byEmail = new Map<string, EveryoneParticipant>();
  for (const p of participants ?? []) {
    const e = norm(p.email);
    if (e && !byEmail.has(e)) byEmail.set(e, p);
  }
  const used = new Set<number>();
  const linkedBy = new Map<number, string>();
  const people: Person[] = members.map((m) => {
    const e = norm(m.email);
    const candidate = e ? byEmail.get(e) : undefined;
    // A participant links to one app person only (the first with that email).
    let match: EveryoneParticipant | undefined;
    let sharesEmailWith: string | null = null;
    if (candidate && !used.has(candidate.id)) {
      used.add(candidate.id);
      linkedBy.set(candidate.id, m.full_name?.trim() || m.email || 'another person');
      match = candidate;
    } else if (candidate) {
      sharesEmailWith = linkedBy.get(candidate.id) ?? null;
    }
    return {
      id: `m:${m.user_id}`,
      name: m.full_name?.trim() || match?.fullName || m.email || 'Unnamed',
      email: m.email,
      phone: m.phone ?? match?.phone ?? null,
      jobTitle: m.job_title,
      avatarUrl: m.avatar_url,
      member: { userId: m.user_id, role: m.role, onboarding: m.onboarding_status },
      participant: match ? { passengerId: match.id, title: match.title } : null,
      // No travel read (not on the event, or it failed) → unknown, never "No flight".
      travel: match && logistics ? (travel.get(match.id) ?? emptyTravel) : null,
      sharesEmailWith,
    };
  });
  for (const p of participants ?? []) {
    if (used.has(p.id)) continue;
    people.push({
      id: `p:${p.id}`,
      name: p.fullName?.trim() || p.email || 'Unnamed',
      email: p.email,
      phone: p.phone,
      jobTitle: null,
      avatarUrl: null,
      member: null,
      participant: { passengerId: p.id, title: p.title },
      travel: logistics ? (travel.get(p.id) ?? emptyTravel) : null,
      sharesEmailWith: null,
    });
  }
  return people;
}

/** Linked = in the app AND a Planner participant (exact email). */
export const isLinked = (p: Person) => !!p.member && !!p.participant;

export const ONBOARDING_LABEL: Record<string, string> = { completed: 'Ready', in_progress: 'Setting up', pending: 'Not started' };
export const appAccessLabel = (p: Person) => (p.member ? (ONBOARDING_LABEL[p.member.onboarding ?? 'pending'] ?? 'Not started') : null);

export const FLIGHT_LABEL: Record<FlightCoverage, string> = {
  both: 'Arrival + departure',
  arrival: 'Arrival only',
  departure: 'Departure only',
  on_file: 'On file',
  none: 'No flight',
};
export const HOTEL_LABEL: Record<HotelCoverage, string> = { booked: 'Hotel booked', not_needed: 'No hotel needed', none: 'No hotel' };

export type EveryoneFilter = 'all' | 'app' | 'participants' | 'both' | 'not_linked' | 'no_flight';
export const EVERYONE_FILTERS: { value: EveryoneFilter; label: string; planner: boolean }[] = [
  { value: 'all', label: 'Everyone', planner: false },
  { value: 'app', label: 'In the app', planner: true },
  { value: 'participants', label: 'Participants', planner: true },
  { value: 'both', label: 'Both', planner: true },
  { value: 'not_linked', label: 'Not linked', planner: true },
  { value: 'no_flight', label: 'No flight', planner: true },
];

export function matchesPerson(p: Person, search: string, filter: EveryoneFilter): boolean {
  const q = search.trim().toLowerCase();
  if (q && !`${p.name} ${p.email ?? ''}`.toLowerCase().includes(q)) return false;
  switch (filter) {
    case 'app':
      return !!p.member;
    case 'participants':
      return !!p.participant;
    case 'both':
      return isLinked(p);
    case 'not_linked':
      return !!p.participant && !p.member;
    case 'no_flight':
      return !!p.participant && p.travel?.flights === 'none';
    default:
      return true;
  }
}
