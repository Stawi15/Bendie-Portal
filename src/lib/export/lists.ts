/**
 * Feature 048c — what each export contains. Pure builders over data the page already has
 * (travel reads its own rows, see loadTravelRows). Contacts appear only where the app returned
 * them to this person (Bendie's can_view_profile_contact rule); otherwise those columns are left out.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExportTable } from '@/lib/export/table';
import { BREAKOUT_MODE_LABELS } from '@/lib/breakoutRooms';
import type { BreakoutMode } from '@/types/database';

const d2 = (n: number) => String(n).padStart(2, '0');
/** Browser local time, as the Agenda page shows it (033). */
export const localDateTime = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${d2(d.getMonth() + 1)}-${d2(d.getDate())} ${d2(d.getHours())}:${d2(d.getMinutes())}`;
};
const cap = (s: string | null | undefined) => (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : '');

export type ExportMember = {
  role: string;
  onboarding_status: string;
  created_at: string;
  player_number?: number | null;
  profiles: { full_name: string | null; email: string | null; phone: string | null; job_title: string | null; contact_loaded?: boolean } | null;
};

export function attendeesTable(members: ExportMember[]): ExportTable {
  const withContacts = members.some((m) => m.profiles?.contact_loaded);
  const headers = ['Name', ...(withContacts ? ['Email', 'Phone'] : []), 'Job title', 'Role', 'Onboarding', 'Player number', 'Added'];
  const rows = members.map((m) => [
    m.profiles?.full_name ?? '',
    ...(withContacts ? [m.profiles?.email ?? '', m.profiles?.phone ?? ''] : []),
    m.profiles?.job_title ?? '',
    cap(m.role),
    cap(m.onboarding_status),
    m.player_number != null ? String(m.player_number) : '',
    localDateTime(m.created_at).slice(0, 10),
  ]);
  return { headers, rows };
}

export type ExportSpeaker = {
  full_name: string | null;
  email: string | null;
  job_title: string | null;
  organization: string | null;
  role_type: string;
  facilitator_group: string | null;
  expertise: string | null;
  linkedin_url: string | null;
  bio: string | null;
  claim_status: string;
};

export function speakersTable(speakers: ExportSpeaker[]): ExportTable {
  return {
    headers: ['Name', 'Email', 'Job title', 'Organisation', 'Role', 'Group', 'Expertise', 'LinkedIn', 'Bio', 'App profile'],
    rows: speakers.map((s) => [s.full_name ?? '', s.email ?? '', s.job_title ?? '', s.organization ?? '', cap(s.role_type), s.facilitator_group ?? '', s.expertise ?? '', s.linkedin_url ?? '', s.bio ?? '', cap(s.claim_status)]),
  };
}

export type ExportSession = {
  id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  location: string | null;
  block_type: string | null;
  audience: string;
  breakout_mode: BreakoutMode;
  facilitator_id: string | null;
  agenda_session_speakers?: { facilitator_id: string; display_order: number }[];
};

/** `breakoutIds`: sessions that have breakout rooms (a session is a breakout only when it has rooms). */
export function sessionsTable(sessions: ExportSession[], speakerNames: Map<string, string>, breakoutIds: Set<string>): ExportTable {
  const speakersOf = (s: ExportSession) => {
    const ids = s.agenda_session_speakers?.length
      ? [...s.agenda_session_speakers].sort((a, b) => a.display_order - b.display_order).map((x) => x.facilitator_id)
      : s.facilitator_id
        ? [s.facilitator_id]
        : [];
    return ids.map((id) => speakerNames.get(id) ?? '').filter(Boolean).join('; ');
  };
  const sorted = [...sessions].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  return {
    headers: ['Title', 'Starts', 'Ends', 'Location', 'Type', 'Audience', 'Breakout', 'Speakers', 'Description'],
    rows: sorted.map((s) => [s.title, localDateTime(s.starts_at), localDateTime(s.ends_at), s.location ?? '', cap(s.block_type), cap(s.audience), breakoutIds.has(s.id) ? (BREAKOUT_MODE_LABELS[s.breakout_mode]?.label ?? '') : '', speakersOf(s), s.description ?? '']),
  };
}

export type ExportTravel = {
  user_id: string;
  type: string;
  title: string | null;
  date: string | null;
  boarding_time: string | null;
  travel_time: string | null;
  route: string | null;
  origin: string | null;
  destination: string | null;
  pickup_vehicle: string | null;
  pickup_location: string | null;
  source_planner_key: string | null;
};

export function travelTable(rows: ExportTravel[], names: Map<string, string>): ExportTable {
  const sorted = [...rows].sort((a, b) => (names.get(a.user_id) ?? '').localeCompare(names.get(b.user_id) ?? '') || (a.date ?? '').localeCompare(b.date ?? ''));
  return {
    headers: ['Attendee', 'Type', 'Title', 'Date', 'Boarding', 'Travel time', 'Route', 'From', 'To', 'Pickup vehicle', 'Pickup location', 'From Bendie Planner'],
    rows: sorted.map((t) => [names.get(t.user_id) ?? '', cap(t.type), t.title ?? '', t.date ?? '', t.boarding_time ?? '', t.travel_time ?? '', t.route ?? '', t.origin ?? '', t.destination ?? '', t.pickup_vehicle ?? '', t.pickup_location ?? '', t.source_planner_key ? 'Yes' : '']),
  };
}

/** Travel rows for the whole event, as this person can read them (RLS), plus attendee names. */
export async function loadTravelRows(client: SupabaseClient, eventId: string): Promise<{ rows: ExportTravel[]; names: Map<string, string> }> {
  const [travel, members] = await Promise.all([
    client
      .from('attendee_travel_details')
      .select('user_id,type,title,date,boarding_time,travel_time,route,origin,destination,pickup_vehicle,pickup_location,source_planner_key')
      .eq('event_id', eventId)
      .order('created_at'),
    client.from('event_members').select('user_id,profiles!event_members_user_id_fkey(full_name)').eq('event_id', eventId),
  ]);
  if (travel.error) throw travel.error;
  if (members.error) throw members.error;
  const names = new Map<string, string>();
  for (const m of (members.data ?? []) as unknown as { user_id: string; profiles: { full_name: string | null } | null }[]) names.set(m.user_id, m.profiles?.full_name ?? '');
  return { rows: (travel.data ?? []) as ExportTravel[], names };
}
