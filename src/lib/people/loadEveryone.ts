import type { SupabaseClient } from '@supabase/supabase-js';
import { eventMemberContacts } from '@/lib/profileContacts';
import type { EveryoneLogistics, EveryoneMember, EveryoneParticipant } from './everyone';

/**
 * Feature 041 — the reads behind "Everyone", all of them today's: the attendee
 * roster (the Attendees & access query, contacts from `get_event_member_contacts`)
 * and, for Planner events, the Participants and travel routes the Participants page
 * uses. A Planner read that is denied or fails never blocks the app list.
 */

export type PlannerState =
  | { state: 'off' } // the event has no Planner
  | { state: 'ok'; participants: EveryoneParticipant[]; logistics: EveryoneLogistics | null }
  | { state: 'unavailable' } // not readable for this person, or Planner still being set up
  | { state: 'error' };

export type EveryoneData = { members: EveryoneMember[]; planner: PlannerState };

type MemberRow = {
  user_id: string;
  role: string;
  onboarding_status: string | null;
  profiles: { full_name: string | null; avatar_url: string | null; job_title: string | null } | null;
};

export async function loadMembers(client: SupabaseClient, eventId: string, signal: AbortSignal): Promise<EveryoneMember[] | null> {
  const [{ data, error }, contacts] = await Promise.all([
    client
      .from('event_members')
      .select('user_id,role,onboarding_status,created_at,profiles!event_members_user_id_fkey(full_name,avatar_url,job_title)')
      .eq('event_id', eventId)
      .order('created_at', { ascending: true })
      .abortSignal(signal),
    eventMemberContacts(client, eventId),
  ]);
  if (error) return null;
  return ((data as unknown as MemberRow[]) ?? []).map((m) => ({
    user_id: m.user_id,
    role: m.role,
    onboarding_status: m.onboarding_status,
    full_name: m.profiles?.full_name ?? null,
    avatar_url: m.profiles?.avatar_url ?? null,
    job_title: m.profiles?.job_title ?? null,
    email: contacts.get(m.user_id)?.email ?? null,
    phone: contacts.get(m.user_id)?.phone ?? null,
  }));
}

export async function loadPlanner(eventId: string, signal: AbortSignal): Promise<PlannerState> {
  const base = `/api/events/${eventId}`;
  let participants: EveryoneParticipant[];
  try {
    const res = await fetch(`${base}/planner-people`, { signal, cache: 'no-store' });
    if (!res.ok) return { state: 'unavailable' };
    const data = await res.json();
    if (data.status) return { state: 'unavailable' }; // still being set up / not linked
    participants = ((data.participants ?? []) as EveryoneParticipant[]).map((p) => ({ id: p.id, fullName: p.fullName, title: p.title, email: p.email, phone: p.phone }));
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    return { state: 'error' };
  }
  const get = (path: string) => fetch(`${base}/planner-logistics/${path}`, { signal, cache: 'no-store' }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
  const [f, h, m] = await Promise.allSettled([get('flights'), get('hotels'), get('ground-transport/movements')]);
  if (signal.aborted) throw new DOMException('aborted', 'AbortError');
  // Flights and hotels are what the travel column shows; without them travel is unknown.
  const logistics: EveryoneLogistics | null =
    f.status === 'fulfilled' && h.status === 'fulfilled'
      ? {
          flights: Array.isArray(f.value?.flights) ? f.value.flights : [],
          hotels: Array.isArray(h.value?.bookings) ? h.value.bookings : [],
          movements: m.status === 'fulfilled' && Array.isArray(m.value?.movements) ? m.value.movements : [],
        }
      : null;
  return { state: 'ok', participants, logistics };
}
