/**
 * Feature 034 — readiness snapshot loaders. They take the CALLER's Supabase
 * client (cookie session on the server), so RLS applies: anything the person
 * can't read becomes `null` ("Not available"), never "missing". Reads only.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { EVENTS_SELECT_COLUMNS, type EventRow } from '../eventColumns';
import type { AgendaSession } from '../agenda';
import { COUNTED_TABLES, GLOBAL_CAPABLE_TABLES } from './sections';
import type { ReadinessData } from './types';
import type { PlannerReadinessCounts } from '../plannerReadinessCounts';

const SESSION_SELECT =
  'id,event_id,title,description,starts_at,ends_at,location,block_type,audience,facilitator_id,accent_color,display_order,breakout_mode,agenda_session_speakers(facilitator_id,display_order)';
const PAGE = 1000;
const MAX_PAGES = 50;

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

/** Reads every row (PostgREST returns at most 1,000 per request). null = refused or failed. */
async function fetchAll<T>(page: (from: number, to: number) => Page<T>): Promise<T[] | null> {
  const out: T[] = [];
  for (let i = 0; i < MAX_PAGES; i++) {
    const { data, error } = await page(i * PAGE, i * PAGE + PAGE - 1);
    if (error || !data) return null;
    out.push(...data);
    if (data.length < PAGE) return out;
  }
  return out;
}

type MemberRow = { event_id: string; role: string; profile: { email: string | null } | null };
const toMember = (m: MemberRow) => ({
  role: m.role,
  // No visible profile = can't tell (null); a visible profile without an email = false.
  hasEmail: m.profile ? !!m.profile.email?.trim() : null,
});

async function loadMembers(client: SupabaseClient, eventIds: string[]) {
  const rows = await fetchAll<MemberRow>((from, to) =>
    client
      .from('event_members')
      .select('event_id,role,profile:profiles!event_members_user_id_fkey(email)')
      .in('event_id', eventIds)
      .order('event_id')
      .order('user_id')
      .range(from, to) as unknown as Page<MemberRow>
  );
  if (rows) return rows;
  // The profile join refused: roles only, emails unknown.
  const roles = await fetchAll<{ event_id: string; role: string }>((from, to) =>
    client.from('event_members').select('event_id,role').in('event_id', eventIds).order('event_id').order('user_id').range(from, to) as unknown as Page<{ event_id: string; role: string }>
  );
  return roles ? roles.map((r) => ({ ...r, profile: null })) : null;
}

const loadSessions = (client: SupabaseClient, eventIds: string[]) =>
  fetchAll<AgendaSession & { event_id: string }>((from, to) =>
    client.from('agenda_sessions').select(SESSION_SELECT).in('event_id', eventIds).order('id').range(from, to) as unknown as Page<AgendaSession & { event_id: string }>
  );

type InterestRow = { event_id: string; question_key: string; question_type: string; option_key: string | null };
const loadInterest = (client: SupabaseClient, eventIds: string[]) =>
  fetchAll<InterestRow>((from, to) =>
    client.from('event_interest_options').select('event_id,question_key,question_type,option_key').in('event_id', eventIds).order('id').range(from, to) as unknown as Page<InterestRow>
  );

const byEvent = <T extends { event_id: string }>(rows: T[] | null, id: string) => (rows ? rows.filter((r) => r.event_id === id) : null);

/** The full snapshot for one event (the Overview). `planner` is passed in by the route. */
export async function loadEventReadinessData(
  client: SupabaseClient,
  eventId: string,
  planner: PlannerReadinessCounts | null | undefined
): Promise<ReadinessData | null> {
  const { data: event, error } = await client.from('events').select(EVENTS_SELECT_COLUMNS).eq('id', eventId).maybeSingle();
  if (error || !event) return null;

  const [countResults, members, sessions, speakers, interest] = await Promise.all([
    Promise.all(
      COUNTED_TABLES.map((table) => {
        // Count on `event_id` (readable in every counted table), as the Dashboard does.
        const q = client.from(table).select('event_id', { count: 'exact', head: true });
        return GLOBAL_CAPABLE_TABLES.has(table) ? q.or(`event_id.eq.${eventId},event_id.is.null`) : q.eq('event_id', eventId);
      })
    ),
    loadMembers(client, [eventId]),
    loadSessions(client, [eventId]),
    fetchAll<{ id: string; bio: string | null; avatar_url: string | null }>((from, to) =>
      client.from('facilitators').select('id,bio,avatar_url').eq('event_id', eventId).order('id').range(from, to) as unknown as Page<{ id: string; bio: string | null; avatar_url: string | null }>
    ),
    loadInterest(client, [eventId]),
  ]);

  const counts: Record<string, number | null> = {};
  COUNTED_TABLES.forEach((t, i) => (counts[t] = countResults[i].error ? null : (countResults[i].count ?? 0)));

  return {
    event: event as unknown as EventRow,
    counts,
    members: members ? members.map(toMember) : null,
    sessions,
    speakers: speakers ? speakers.map((s) => ({ id: s.id, hasBio: !!s.bio?.trim(), hasPhoto: !!s.avatar_url?.trim() })) : null,
    interestRows: interest,
    planner,
    now: new Date(),
  };
}

/**
 * Snapshots for many events (the organisation lists). Only what the headline and the
 * blocking/warning counts depend on is loaded — section counts, speakers and Planner
 * coverage are recommended-only and are left out (their rules show "Not available").
 */
export async function loadSummaryData(client: SupabaseClient, eventIds: string[]): Promise<ReadinessData[]> {
  const { data: events, error } = await client.from('events').select(EVENTS_SELECT_COLUMNS).in('id', eventIds);
  if (error || !events?.length) return [];
  const ids = (events as unknown as EventRow[]).map((e) => e.id);
  const [members, sessions, interest] = await Promise.all([
    loadMembers(client, ids),
    loadSessions(client, ids),
    loadInterest(client, ids),
  ]);
  const now = new Date();
  return (events as unknown as EventRow[]).map((event) => ({
    event,
    counts: {},
    members: byEvent(members, event.id)?.map(toMember) ?? null,
    sessions: byEvent(sessions, event.id),
    speakers: null,
    interestRows: byEvent(interest, event.id),
    planner: undefined,
    now,
  }));
}
