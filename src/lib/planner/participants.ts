import type { ParticipantLogisticsInfo } from '@/components/portal/PlannerPeopleList';

/**
 * Feature 044a — Participants table (pure). Travel gaps read today's per-participant
 * logistics summary (the Participants page's own aggregate fetch): a flight label of
 * "Missing" or no record means no flight; no hotel label means no booking (today's page
 * shows that as "Missing" too); no transport label means unassigned.
 */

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
