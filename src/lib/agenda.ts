/**
 * Feature 033 — Agenda domain module (constitution v2.0.0, Principle II).
 *
 * The single home for agenda reads, writes and rules used by the Agenda page in
 * both layouts. Every function takes the caller's Supabase client, so it runs
 * under that caller's RLS; it never creates a client and never uses the service
 * role. Behaviour is moved unchanged from the Agenda page (same columns, same
 * validation messages, same save order). Breakout rooms are only ever written
 * through `save_breakout_rooms` (never `agenda_sessions.breakout_rooms`).
 *
 * Times are the browser's local time, as on today's page.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { getField, parseFlexibleDate, type ColumnSpec, type RowResult } from './csvImport';
import { friendlyError } from './userFacingError';
import {
  normalizeName,
  sessionMatchKey,
  toSaveRoomsPayload,
  validateRoomForms,
  type BreakoutRoomForm,
  type BreakoutRoomItemRow,
  type BreakoutRoomRow,
} from './breakoutRooms';
import type { BreakoutMode, SaveBreakoutRoomsResult } from '../types/database';

// ─── Types ──────────────────────────────────────────────────────────────────

export type AgendaSession = {
  id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  location: string | null;
  block_type: string | null;
  audience: string;
  facilitator_id: string | null;
  accent_color: string | null;
  display_order: number;
  breakout_mode: BreakoutMode;
  agenda_session_speakers?: { facilitator_id: string; display_order: number }[];
};

export type AgendaSpeaker = { id: string; full_name: string | null; email: string | null };

export type AssignmentRow = { session_id: string; room_id: string; user_id: string };

export type SessionSpeakerLink = {
  /** Stable React key — equals dbId when loaded, a generated id when newly added. */
  key: string;
  /** agenda_session_speakers.id — null until saved. */
  dbId: string | null;
  facilitator_id: string;
  speaker_type: string;
};

export type SessionForm = {
  title: string;
  description: string;
  starts_at: string;
  ends_at: string;
  location: string;
  block_type: string;
  audience: string;
  accent_color: string;
};

export type SessionFieldErrors = { title?: string; starts_at?: string; ends_at?: string };

export type EventDates = { starts_at: string | null; ends_at: string | null };

export const EMPTY_SESSION_FORM: SessionForm = {
  title: '',
  description: '',
  starts_at: '',
  ends_at: '',
  location: '',
  block_type: 'session',
  audience: 'everyone',
  accent_color: '',
};

export const BLOCK_TYPES = ['session', 'activity', 'meal', 'transfer', 'freetime', 'ceremony', 'break'];
export const BLOCK_TYPE_LABELS: Record<string, string> = {
  session: 'Session',
  activity: 'Activity',
  meal: 'Meal',
  transfer: 'Transfer',
  freetime: 'Free time',
  ceremony: 'Ceremony',
  break: 'Break',
};

export const BLOCK_COLOR: Record<string, string> = {
  session: 'bg-primary/10 text-primary',
  activity: 'bg-green-100 text-green-700',
  meal: 'bg-orange-100 text-orange-700',
  transfer: 'bg-surface-container-low text-on-surface-variant',
  freetime: 'bg-purple-100 text-purple-700',
  ceremony: 'bg-secondary/10 text-secondary',
  break: 'bg-surface-container-low text-on-surface-variant',
};

/** The session-type fallback accents (session data colours shown in the app). */
export const BLOCK_ACCENT: Record<string, string> = {
  session: '#3B82F6',
  activity: '#16A34A',
  meal: '#EA580C',
  transfer: '#94A3B8',
  freetime: '#9333EA',
  ceremony: '#0D9488',
  break: '#94A3B8',
};

export const sessionAccent = (s: Pick<AgendaSession, 'accent_color' | 'block_type'>) =>
  s.accent_color || (s.block_type ? BLOCK_ACCENT[s.block_type] : undefined) || '#3B82F6';

export const SPEAKER_TYPES = ['speaker', 'panelist', 'moderator', 'facilitator', 'host'] as const;
export const SPEAKER_TYPE_LABELS: Record<string, string> = {
  speaker: 'Speaker',
  panelist: 'Panelist',
  moderator: 'Moderator',
  facilitator: 'Facilitator',
  host: 'Host',
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

// ─── Local-time helpers ─────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * ISO → `datetime-local` value in the browser's LOCAL time. Feature 016 fix: this used
 * `toISOString().slice(0, 16)` (UTC) while saving parses the input as local time, so in
 * any non-UTC timezone opening and re-saving a session shifted it by the UTC offset.
 */
export function toLocal(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Local calendar day (matches the date shown in the chip and on the session). */
export function dateKeyOf(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDateLabel(iso: string) {
  return new Date(iso).toLocaleDateString('en-ZA', { weekday: 'short', day: '2-digit', month: 'short' });
}

export function formatTimeOnly(iso: string) {
  return new Date(iso).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' });
}

// ─── Session rules ──────────────────────────────────────────────────────────

/**
 * The session's lead speaker. The Portal keeps `facilitator_id` in step with the first linked
 * speaker, but sessions written elsewhere can have speaker links and no `facilitator_id`;
 * fall back to the first link so they don't show "No speaker".
 */
export const leadSpeakerId = (s: AgendaSession): string | null =>
  s.facilitator_id ??
  [...(s.agenda_session_speakers ?? [])].sort((a, b) => a.display_order - b.display_order)[0]
    ?.facilitator_id ??
  null;

/** Every speaker on the session: the lead first, then linked speakers in order. */
export function sessionSpeakerIds(s: AgendaSession): string[] {
  const ids: string[] = [];
  const lead = leadSpeakerId(s);
  if (lead) ids.push(lead);
  for (const l of [...(s.agenda_session_speakers ?? [])].sort((a, b) => a.display_order - b.display_order)) {
    if (!ids.includes(l.facilitator_id)) ids.push(l.facilitator_id);
  }
  return ids;
}

export function validateSessionForm(form: SessionForm): SessionFieldErrors {
  const errors: SessionFieldErrors = {};
  if (!form.title.trim()) errors.title = 'Give the session a title.';
  if (!form.starts_at) errors.starts_at = 'Choose when the session starts.';
  if (!form.ends_at) errors.ends_at = 'Choose when the session ends.';
  else if (form.starts_at && new Date(form.ends_at) <= new Date(form.starts_at))
    errors.ends_at = 'The end must be after the start.';
  return errors;
}

/** Breakout checks run before saving (today's messages); null = fine. */
export function validateSessionRooms(isBreakout: boolean, rooms: BreakoutRoomForm[]): string | null {
  if (isBreakout && rooms.length === 0)
    return 'A breakout session needs at least one room — add a room, or choose Regular session.';
  return validateRoomForms(rooms);
}

export function sessionToForm(s: AgendaSession): SessionForm {
  return {
    title: s.title,
    description: s.description ?? '',
    starts_at: toLocal(s.starts_at),
    ends_at: toLocal(s.ends_at),
    location: s.location ?? '',
    block_type: s.block_type ?? 'session',
    audience: s.audience,
    accent_color: s.accent_color ?? '',
  };
}

/** "More options" opens automatically when the session already uses audience or accent. */
export const usesMoreOptions = (s: Pick<AgendaSession, 'audience' | 'accent_color'>) =>
  (!!s.audience && s.audience !== 'everyone') || !!s.accent_color;

/**
 * Feature 016 — Save & Add Another: the next session usually follows this one in the
 * same place, so it starts when this one ended (same length) with the same type and
 * location. Title, description, speakers and breakout rooms are cleared by the caller.
 */
export function nextSessionForm(form: SessionForm): SessionForm {
  const lengthMs = new Date(form.ends_at).getTime() - new Date(form.starts_at).getTime();
  const nextStart = new Date(form.ends_at);
  return {
    ...EMPTY_SESSION_FORM,
    block_type: form.block_type,
    location: form.location,
    starts_at: toLocal(nextStart.toISOString()),
    ends_at: toLocal(new Date(nextStart.getTime() + lengthMs).toISOString()),
  };
}

export function saveSuccessMessage(wasEdit: boolean, removedPeople: number) {
  return `${wasEdit ? 'Session updated' : 'Session added'}${
    removedPeople > 0
      ? ` — ${removedPeople} ${removedPeople === 1 ? 'person' : 'people'} unassigned from removed rooms`
      : ''
  }`;
}

// ─── Reads ──────────────────────────────────────────────────────────────────

const SESSION_COLUMNS =
  'id,title,description,starts_at,ends_at,location,block_type,audience,facilitator_id,accent_color,display_order,breakout_mode';

export type AgendaData = {
  sessions: AgendaSession[];
  speakers: AgendaSpeaker[];
  roomRows: BreakoutRoomRow[];
  itemRows: BreakoutRoomItemRow[];
  assignments: AssignmentRow[];
  attendeeIds: Set<string>;
  errors: { sessions: boolean; speakers: boolean; rooms: boolean; assignments: boolean };
};

export async function listAgenda(
  client: SupabaseClient,
  eventId: string,
  signal?: AbortSignal
): Promise<AgendaData> {
  const q = <T extends { abortSignal: (s: AbortSignal) => T }>(b: T) => (signal ? b.abortSignal(signal) : b);
  const [sessRes, facRes, roomRes, itemRes, assignRes, attendeeRes] = await Promise.all([
    q(
      client
        .from('agenda_sessions')
        .select(`${SESSION_COLUMNS},agenda_session_speakers(facilitator_id,display_order)`)
        .eq('event_id', eventId)
        .order('starts_at')
    ),
    q(client.from('facilitators').select('id,full_name,email').eq('event_id', eventId).order('display_order')),
    q(
      client
        .from('agenda_breakout_rooms')
        .select('id,session_id,name,description,location,facilitator_id,facilitator_name,capacity,display_order')
        .eq('event_id', eventId)
        .order('display_order')
    ),
    q(
      client
        .from('agenda_breakout_room_items')
        .select('id,room_id,title,description,starts_at,ends_at,location,display_order')
        .eq('event_id', eventId)
        .order('display_order')
    ),
    q(client.from('agenda_breakout_assignments').select('session_id,room_id,user_id').eq('event_id', eventId)),
    q(client.from('event_members').select('user_id').eq('event_id', eventId).eq('role', 'attendee')),
  ]);
  return {
    sessions: (sessRes.data ?? []) as AgendaSession[],
    speakers: (facRes.data ?? []) as AgendaSpeaker[],
    roomRows: (roomRes.data ?? []) as BreakoutRoomRow[],
    itemRows: (itemRes.data ?? []) as BreakoutRoomItemRow[],
    assignments: (assignRes.data ?? []) as AssignmentRow[],
    attendeeIds: new Set(((attendeeRes.data ?? []) as { user_id: string }[]).map((m) => m.user_id)),
    errors: {
      sessions: !!sessRes.error,
      speakers: !!facRes.error,
      rooms: !!(roomRes.error || itemRes.error),
      assignments: !!(assignRes.error || attendeeRes.error),
    },
  };
}

export async function getEventDates(client: SupabaseClient, eventId: string): Promise<EventDates | null> {
  const { data, error } = await client.from('events').select('starts_at,ends_at').eq('id', eventId).maybeSingle();
  if (error || !data) return null;
  return data as EventDates;
}

export async function listSessionSpeakerLinks(
  client: SupabaseClient,
  sessionId: string
): Promise<{ data: SessionSpeakerLink[]; error?: undefined } | { data?: undefined; error: unknown }> {
  const { data, error } = await client
    .from('agenda_session_speakers')
    .select('id,facilitator_id,speaker_type,display_order')
    .eq('session_id', sessionId)
    .order('display_order');
  if (error) return { error };
  return {
    data: ((data ?? []) as { id: string; facilitator_id: string; speaker_type: string }[]).map((row) => ({
      key: row.id,
      dbId: row.id,
      facilitator_id: row.facilitator_id,
      speaker_type: row.speaker_type,
    })),
  };
}

/** Room headcounts: current attendees only; the delete warning counts every assignment (Feature 021 R6). */
export function roomCounts(assignments: AssignmentRow[], attendeeIds: Set<string>) {
  const headcountByRoom: Record<string, number> = {};
  const assignedTotalByRoom: Record<string, number> = {};
  for (const a of assignments) {
    assignedTotalByRoom[a.room_id] = (assignedTotalByRoom[a.room_id] ?? 0) + 1;
    if (attendeeIds.has(a.user_id)) headcountByRoom[a.room_id] = (headcountByRoom[a.room_id] ?? 0) + 1;
  }
  return { headcountByRoom, assignedTotalByRoom };
}

export function roomsBySession(roomRows: BreakoutRoomRow[]) {
  const map = new Map<string, BreakoutRoomRow[]>();
  for (const r of roomRows) map.set(r.session_id, [...(map.get(r.session_id) ?? []), r]);
  return map;
}

// ─── Writes ─────────────────────────────────────────────────────────────────

export type SaveSessionArgs = {
  eventId: string;
  /** The session being edited, or null for a new one. */
  editingId: string | null;
  form: SessionForm;
  speakers: SessionSpeakerLink[];
  originalSpeakerIds: Set<string>;
  rooms: BreakoutRoomForm[];
  mode: BreakoutMode;
  /** The edited session had saved rooms (so an empty list prunes them). */
  hadRooms: boolean;
  /** display_order for a new session (today: the session count). */
  displayOrder: number;
  /** Non-fatal problems (speaker links), shown as they are today. */
  onWarning: (message: string) => void;
};

export type SaveSessionResult =
  | { ok: true; sessionId: string; removedPeople: number }
  | { ok: false; stage: 'session'; message: string }
  | { ok: false; stage: 'rooms'; message: string; sessionId: string };

export function formToPayload(form: SessionForm, speakers: SessionSpeakerLink[], rooms: BreakoutRoomForm[], mode: BreakoutMode) {
  return {
    title: form.title,
    description: form.description || null,
    starts_at: new Date(form.starts_at).toISOString(),
    ends_at: new Date(form.ends_at).toISOString(),
    location: form.location || null,
    block_type: form.block_type || null,
    audience: form.audience || 'everyone',
    facilitator_id: speakers[0]?.facilitator_id ?? null,
    accent_color: form.accent_color || null,
    // Rooms themselves are saved below through save_breakout_rooms (Feature 021); the
    // session's breakout_rooms JSON is derived by the database and never written here.
    breakout_mode: rooms.length > 0 ? mode : ('attendee_choice' as BreakoutMode),
  };
}

/** Saves a session, then its speaker links, then its rooms — today's order and messages. */
export async function saveSession(client: SupabaseClient, a: SaveSessionArgs): Promise<SaveSessionResult> {
  const payload = formToPayload(a.form, a.speakers, a.rooms, a.mode);
  let sessionId: string;
  if (a.editingId) {
    const { error } = await client.from('agenda_sessions').update(payload).eq('id', a.editingId);
    if (error) return { ok: false, stage: 'session', message: friendlyError(error) };
    sessionId = a.editingId;
  } else {
    const { data, error } = await client
      .from('agenda_sessions')
      .insert({ ...payload, event_id: a.eventId, display_order: a.displayOrder })
      .select()
      .single();
    if (error) return { ok: false, stage: 'session', message: friendlyError(error) };
    sessionId = (data as { id: string }).id;
  }

  const toDelete = [...a.originalSpeakerIds].filter((id) => !a.speakers.some((s) => s.dbId === id));
  if (toDelete.length > 0) {
    const { error } = await client.from('agenda_session_speakers').delete().in('id', toDelete);
    if (error) a.onWarning(friendlyError(error, 'Some speakers couldn’t be removed from this session — try again.'));
  }
  for (let i = 0; i < a.speakers.length; i++) {
    const sp = a.speakers[i];
    if (sp.dbId) {
      const { error } = await client
        .from('agenda_session_speakers')
        .update({ speaker_type: sp.speaker_type, display_order: i })
        .eq('id', sp.dbId);
      if (error) a.onWarning(friendlyError(error, 'A speaker on this session couldn’t be updated — try again.'));
    } else {
      const { error } = await client.from('agenda_session_speakers').insert({
        session_id: sessionId,
        facilitator_id: sp.facilitator_id,
        speaker_type: sp.speaker_type,
        display_order: i,
      });
      if (error) a.onWarning(friendlyError(error, 'A speaker couldn’t be added to this session — try again.'));
    }
  }

  let removedPeople = 0;
  if (a.rooms.length > 0 || (!!a.editingId && a.hadRooms)) {
    const { data, error } = await client.rpc('save_breakout_rooms', {
      p_session_id: sessionId,
      p_rooms: toSaveRoomsPayload(a.rooms),
      p_prune: true,
    });
    const result = data as SaveBreakoutRoomsResult | null;
    if (error || !result || !result.ok) {
      const failure = result && !result.ok ? result : null;
      const message = error
        ? friendlyError(error, 'The breakout rooms couldn’t be saved — try again.')
        : failure?.reason === 'no_event'
          ? 'Breakout rooms need a session that belongs to an event.'
          : (failure?.message ?? 'The breakout rooms couldn’t be saved — try again.');
      return { ok: false, stage: 'rooms', sessionId, message: `Session saved, but the rooms weren’t: ${message}` };
    }
    removedPeople = result.removed_assignments;
  }
  return { ok: true, sessionId, removedPeople };
}

/**
 * After a new session's rooms failed: the session row and its speaker links exist now,
 * so a retry must update them instead of re-adding (today's behaviour).
 */
export async function reloadSessionForRetry(client: SupabaseClient, sessionId: string) {
  const { data: created } = await client.from('agenda_sessions').select(SESSION_COLUMNS).eq('id', sessionId).maybeSingle();
  const links = await listSessionSpeakerLinks(client, sessionId);
  return { session: (created as AgendaSession | null) ?? null, links: links.data ?? [] };
}

export async function deleteSession(client: SupabaseClient, id: string): Promise<{ error?: unknown }> {
  const { error } = await client.from('agenda_sessions').delete().eq('id', id);
  return error ? { error } : {};
}

// ─── Spreadsheet import (moved verbatim from the Agenda page) ───────────────

export type AgendaCsvRow = {
  rowIndex: number;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  location: string | null;
  /** null = left blank (new sessions default to 'session'; updates keep the current value). */
  block_type: string | null;
  /** null = left blank (new sessions default to 'everyone'; updates keep the current value). */
  audience: string | null;
  facilitator_id: string | null;
  facilitator_ids: string[];
  accent_color: string | null;
  /** Feature 021 — set when this row is one room of a breakout session. */
  room: { name: string; capacity?: number; facilitatorId?: string } | null;
};

export const AGENDA_CSV_COLUMNS: ColumnSpec[] = [
  { key: 'title', label: 'Title', required: true },
  { key: 'starts_at', label: 'Start (YYYY-MM-DD HH:mm)', required: true },
  { key: 'ends_at', label: 'End (YYYY-MM-DD HH:mm)', required: true },
  { key: 'location', label: 'Location' },
  { key: 'block_type', label: 'Block Type' },
  { key: 'audience', label: 'Audience' },
  // Template header is "speakers"; the parser still accepts "speaker" and the pre-rename "facilitator" header.
  { key: 'speakers', label: 'Speaker(s) (name or email; semicolon-separated for multiple)' },
  { key: 'accent_color', label: 'Accent Color' },
  { key: 'description', label: 'Description' },
  // Feature 021 — a breakout session is one row per room with the same title and times.
  { key: 'breakout_room', label: 'Breakout room (blank = regular session)' },
  { key: 'room_capacity', label: 'Room capacity (blank = no limit)' },
  { key: 'room_facilitator', label: 'Room facilitator (speaker name or email)' },
];

export const AGENDA_CSV_SAMPLES: Record<string, string>[] = [
  {
    title: 'Opening Keynote',
    starts_at: '2026-09-01 09:00',
    ends_at: '2026-09-01 10:00',
    location: 'Main Hall',
    block_type: 'session',
    audience: 'everyone',
    speakers: 'Jane Smith; John Doe',
    accent_color: '#3B82F6',
    description: 'Welcome address and event overview.',
  },
  {
    title: 'Lunch Break',
    starts_at: '2026-09-01 12:30',
    ends_at: '2026-09-01 13:30',
    location: 'Dining Tent',
    block_type: 'meal',
    audience: 'everyone',
    speakers: '',
    accent_color: '',
    description: '',
  },
  {
    title: 'Afternoon Breakouts',
    starts_at: '2026-09-01 14:00',
    ends_at: '2026-09-01 16:00',
    location: '',
    block_type: 'session',
    audience: 'everyone',
    speakers: '',
    accent_color: '',
    description: 'Choose one room.',
    breakout_room: 'Room A: Innovation Lab',
    room_capacity: '30',
    room_facilitator: 'Jane Smith',
  },
  {
    title: 'Afternoon Breakouts',
    starts_at: '2026-09-01 14:00',
    ends_at: '2026-09-01 16:00',
    location: '',
    block_type: 'session',
    audience: 'everyone',
    speakers: '',
    accent_color: '',
    description: '',
    breakout_room: 'Room B: Leadership Circle',
    room_capacity: '25',
    room_facilitator: '',
  },
];

export function parseAgendaCsvRow(
  raw: Record<string, string>,
  rowIndex: number,
  facilitators: AgendaSpeaker[]
): RowResult<AgendaCsvRow> {
  const errors: string[] = [];

  const title = getField(raw, 'title');
  if (!title) errors.push('title is required');

  const startsAtRaw = getField(raw, 'starts_at');
  const endsAtRaw = getField(raw, 'ends_at');
  const startsAt = parseFlexibleDate(startsAtRaw);
  const endsAt = parseFlexibleDate(endsAtRaw);
  if (!startsAt) errors.push('starts_at is not a valid date/time');
  if (!endsAt) errors.push('ends_at is not a valid date/time');
  if (startsAt && endsAt && endsAt.getTime() <= startsAt.getTime()) errors.push('ends_at must be after starts_at');

  const blockTypeRaw = getField(raw, 'block_type').toLowerCase();
  if (blockTypeRaw && !BLOCK_TYPES.includes(blockTypeRaw)) {
    errors.push(`block_type must be one of: ${BLOCK_TYPES.join(', ')}`);
  }

  const accentColor = getField(raw, 'accent_color');
  if (accentColor && !HEX_COLOR_RE.test(accentColor)) {
    errors.push('accent_color must be a hex color like #3B82F6');
  }

  const facilitatorIds: string[] = [];
  const facilitatorRaw = getField(raw, 'speakers') || getField(raw, 'speaker') || getField(raw, 'facilitator');
  if (facilitatorRaw) {
    const names = facilitatorRaw.split(';').map((n) => n.trim()).filter(Boolean);
    for (const name of names) {
      const match = facilitators.find(
        (f) =>
          (f.full_name ?? '').toLowerCase() === name.toLowerCase() ||
          (f.email ?? '').toLowerCase() === name.toLowerCase()
      );
      if (!match) errors.push(`Speaker "${name}" not found — add them on the Speakers tab first`);
      else if (!facilitatorIds.includes(match.id)) facilitatorIds.push(match.id);
    }
  }

  // Feature 021 — breakout room columns (one row per room; same title and times on each row).
  let room: AgendaCsvRow['room'] = null;
  const roomName = getField(raw, 'breakout_room');
  const roomCapacityRaw = getField(raw, 'room_capacity');
  const roomFacilitatorRaw = getField(raw, 'room_facilitator');
  if (roomName) {
    if (roomName.length > 200) errors.push('breakout_room must be 200 characters or fewer');
    room = { name: roomName };
    if (roomCapacityRaw) {
      if (!/^[1-9]\d*$/.test(roomCapacityRaw))
        errors.push('room_capacity must be a whole number of 1 or more (or blank for no limit)');
      else room.capacity = Number(roomCapacityRaw);
    }
    if (roomFacilitatorRaw) {
      const f = facilitators.find(
        (x) =>
          normalizeName(x.full_name ?? '') === normalizeName(roomFacilitatorRaw) ||
          normalizeName(x.email ?? '') === normalizeName(roomFacilitatorRaw)
      );
      if (!f) errors.push(`Room facilitator "${roomFacilitatorRaw}" not found — add them on the Speakers tab first`);
      else room.facilitatorId = f.id;
    }
  } else if (roomCapacityRaw || roomFacilitatorRaw) {
    errors.push('breakout_room is required when room_capacity or room_facilitator is filled');
  }

  const data: AgendaCsvRow = {
    rowIndex,
    title,
    description: getField(raw, 'description') || null,
    starts_at: startsAt?.toISOString() ?? '',
    ends_at: endsAt?.toISOString() ?? '',
    location: getField(raw, 'location') || null,
    block_type: blockTypeRaw || null,
    audience: getField(raw, 'audience') || null,
    facilitator_id: facilitatorIds[0] ?? null,
    facilitator_ids: facilitatorIds,
    accent_color: accentColor || null,
    room,
  };

  return { rowIndex, raw, data: errors.length === 0 ? data : undefined, errors };
}

/**
 * Feature 021 — rows with the same title and start are one session. Several rows only make sense
 * for a breakout (one row per room); their session details must not disagree.
 */
export function refineAgendaCsv(results: RowResult<AgendaCsvRow>[]): RowResult<AgendaCsvRow>[] {
  const groups = new Map<string, RowResult<AgendaCsvRow>[]>();
  for (const r of results) {
    if (!r.data) continue;
    const key = sessionMatchKey(r.data.title, r.data.starts_at);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const extraErrors = new Map<number, string[]>();
  const add = (rowIndex: number, message: string) =>
    extraErrors.set(rowIndex, [...(extraErrors.get(rowIndex) ?? []), message]);
  for (const rows of groups.values()) {
    if (rows.length < 2) continue;
    if (rows.some((r) => !r.data!.room)) {
      for (const r of rows)
        add(
          r.rowIndex,
          `"${r.data!.title}" appears more than once at the same start — for a breakout, fill breakout_room on every row; otherwise remove the extra row`
        );
      continue;
    }
    const seenRooms = new Set<string>();
    const first = rows[0].data!;
    // Compare each detail with the first row that fills it in (T035), not only the first row.
    const firstFilled: Partial<
      Record<'location' | 'description' | 'block_type' | 'audience' | 'accent_color' | 'speakers', string>
    > = {};
    for (const r of rows) {
      const d = r.data!;
      const roomKey = normalizeName(d.room!.name);
      if (seenRooms.has(roomKey)) add(r.rowIndex, `Room "${d.room!.name}" is listed twice for "${d.title}"`);
      seenRooms.add(roomKey);
      if (d.ends_at !== first.ends_at)
        add(
          r.rowIndex,
          `ends_at differs from the first row of "${d.title}" — every room of a breakout shares the session's times`
        );
      for (const field of ['location', 'description', 'block_type', 'audience', 'accent_color'] as const) {
        const value = d[field];
        if (!value) continue;
        if (firstFilled[field] === undefined) firstFilled[field] = value;
        else if (firstFilled[field] !== value)
          add(r.rowIndex, `${field} differs from an earlier row of "${d.title}" — fill it in on one row only`);
      }
      if (d.facilitator_ids.length > 0) {
        const speakers = d.facilitator_ids.join();
        if (firstFilled.speakers === undefined) firstFilled.speakers = speakers;
        else if (firstFilled.speakers !== speakers)
          add(r.rowIndex, `speakers differ from an earlier row of "${d.title}" — fill them in on one row only`);
      }
    }
  }
  return results.map((r) =>
    extraErrors.has(r.rowIndex) ? { ...r, data: undefined, errors: [...r.errors, ...extraErrors.get(r.rowIndex)!] } : r
  );
}

/**
 * Sets a session's speakers to `speakerIds` (in order) for a spreadsheet update. Existing links
 * are kept (and re-ordered), new ones inserted, and only after that succeeds are the links that
 * are no longer listed deleted — a failure part-way leaves the old speakers in place.
 * Returns an error message, or null.
 */
export async function replaceSessionSpeakers(
  client: SupabaseClient,
  sessionId: string,
  speakerIds: string[]
): Promise<string | null> {
  const { data: existing, error: loadError } = await client
    .from('agenda_session_speakers')
    .select('id,facilitator_id')
    .eq('session_id', sessionId);
  if (loadError) return friendlyError(loadError);
  const rows = (existing ?? []) as { id: string; facilitator_id: string }[];
  const byFacilitator = new Map(rows.map((row) => [row.facilitator_id, row.id]));
  for (let i = 0; i < speakerIds.length; i++) {
    const linkId = byFacilitator.get(speakerIds[i]);
    const { error } = linkId
      ? await client.from('agenda_session_speakers').update({ display_order: i }).eq('id', linkId)
      : await client
          .from('agenda_session_speakers')
          .insert({ session_id: sessionId, facilitator_id: speakerIds[i], speaker_type: 'speaker', display_order: i });
    if (error) return friendlyError(error);
  }
  const toRemove = rows.filter((row) => !speakerIds.includes(row.facilitator_id)).map((row) => row.id);
  if (toRemove.length > 0) {
    const { error } = await client.from('agenda_session_speakers').delete().in('id', toRemove);
    if (error) return friendlyError(error);
  }
  return null;
}

/**
 * Feature 021 — imports the agenda spreadsheet session by session. A session whose title and start
 * match an existing one is updated (blank cells keep current values) instead of duplicated; rows
 * with breakout_room become that session's rooms.
 */
export async function importAgendaAll(
  client: SupabaseClient,
  eventId: string,
  rows: AgendaCsvRow[],
  sessions: AgendaSession[]
) {
  const groups = new Map<string, AgendaCsvRow[]>();
  for (const r of rows) {
    const key = sessionMatchKey(r.title, r.starts_at);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const outcomes: { rowIndex: number; error?: string; notice?: string }[] = [];
  let newCount = 0;
  for (const [key, groupRows] of groups) {
    const report = (error?: string, notice?: string) =>
      groupRows.forEach((r) => outcomes.push({ rowIndex: r.rowIndex, error, notice }));
    // Session details come from the first row that fills each field.
    const pick = <K extends keyof AgendaCsvRow>(field: K) => groupRows.find((r) => r[field])?.[field] ?? null;
    const first = groupRows[0];
    const speakerIds = groupRows.find((r) => r.facilitator_ids.length > 0)?.facilitator_ids ?? [];
    const matches = sessions.filter((s) => sessionMatchKey(s.title, s.starts_at) === key);
    if (matches.length > 1) {
      report(`More than one session "${first.title}" already starts at this time — rename one in the agenda so they can be told apart`);
      continue;
    }

    let sessionId: string;
    let notice: string | undefined;
    if (matches.length === 1) {
      const patch: Record<string, unknown> = { ends_at: first.ends_at };
      for (const field of ['description', 'location', 'block_type', 'audience', 'accent_color'] as const) {
        const value = pick(field);
        if (value) patch[field] = value;
      }
      if (speakerIds.length > 0) patch.facilitator_id = speakerIds[0];
      const { error } = await client.from('agenda_sessions').update(patch).eq('id', matches[0].id);
      if (error) {
        report(friendlyError(error, 'This session couldn’t be updated.'));
        continue;
      }
      sessionId = matches[0].id;
      notice = 'Updated the existing session';
      if (speakerIds.length > 0) {
        // Replace speakers without ever leaving the session speakerless: keep/reorder the links that
        // stay, add the new ones, and only then remove links that are no longer listed.
        const speakerError = await replaceSessionSpeakers(client, sessionId, speakerIds);
        if (speakerError) {
          report(`Session updated but its speakers couldn’t be: ${speakerError}`);
          continue;
        }
      }
    } else {
      const { data, error } = await client
        .from('agenda_sessions')
        .insert({
          event_id: eventId,
          title: first.title,
          starts_at: first.starts_at,
          ends_at: first.ends_at,
          description: pick('description'),
          location: pick('location'),
          block_type: pick('block_type') ?? 'session',
          audience: pick('audience') ?? 'everyone',
          accent_color: pick('accent_color'),
          facilitator_id: speakerIds[0] ?? null,
          display_order: sessions.length + newCount,
        })
        .select('id')
        .single();
      if (error) {
        report(friendlyError(error, 'This session couldn’t be added.'));
        continue;
      }
      sessionId = (data as { id: string }).id;
      newCount += 1;
      if (speakerIds.length > 0) {
        const { error: speakerError } = await client.from('agenda_session_speakers').insert(
          speakerIds.map((facilitatorId, i) => ({
            session_id: sessionId,
            facilitator_id: facilitatorId,
            speaker_type: 'speaker',
            display_order: i,
          }))
        );
        if (speakerError) {
          report(`Session added but its speakers couldn’t be: ${friendlyError(speakerError)}`);
          continue;
        }
      }
    }

    const roomRowsInFile = groupRows.filter((r) => r.room);
    if (roomRowsInFile.length > 0) {
      const { data, error } = await client.rpc('save_breakout_rooms', {
        p_session_id: sessionId,
        p_rooms: roomRowsInFile.map((r) => ({
          name: r.room!.name,
          ...(r.room!.capacity !== undefined ? { capacity: r.room!.capacity } : {}),
          ...(r.room!.facilitatorId ? { facilitator_id: r.room!.facilitatorId } : {}),
        })),
        p_prune: false,
      });
      const result = data as SaveBreakoutRoomsResult | null;
      const failure = result && !result.ok ? result : null;
      if (error || !result || failure) {
        report(`Session saved but its rooms weren’t: ${error ? friendlyError(error) : (failure?.message ?? 'try again')}`);
        continue;
      }
      notice = `${notice ? `${notice}; ` : ''}${roomRowsInFile.length} breakout room${roomRowsInFile.length !== 1 ? 's' : ''}`;
    }
    report(undefined, notice);
  }
  return outcomes;
}

// ─── Search, filters, sort, days ────────────────────────────────────────────

/** Title, description, location or a speaker's name (`speakerIds` = which speakers count). */
export function matchesSessionSearch(
  s: AgendaSession,
  query: string,
  speakerName: (id: string) => string | null | undefined,
  speakerIds: string[]
) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    s.title.toLowerCase().includes(q) ||
    (s.description ?? '').toLowerCase().includes(q) ||
    (s.location ?? '').toLowerCase().includes(q) ||
    speakerIds.some((id) => (speakerName(id) ?? '').toLowerCase().includes(q))
  );
}

export type AgendaFilters = {
  type: string | null;
  format: 'regular' | 'breakout' | null;
  conflictsOnly: boolean;
};
export const NO_AGENDA_FILTERS: AgendaFilters = { type: null, format: null, conflictsOnly: false };
export const isAgendaFiltered = (search: string, f: AgendaFilters) =>
  !!search.trim() || !!f.type || !!f.format || f.conflictsOnly;

export function applyAgendaFilters(
  sessions: AgendaSession[],
  f: AgendaFilters,
  isBreakout: (s: AgendaSession) => boolean,
  hasConflict: (s: AgendaSession) => boolean
) {
  return sessions.filter(
    (s) =>
      (!f.type || (s.block_type ?? '') === f.type) &&
      (!f.format || (f.format === 'breakout') === isBreakout(s)) &&
      (!f.conflictsOnly || hasConflict(s))
  );
}

export type DayGroup = { key: string; count: number; label: string };

export function dayGroups(sessions: AgendaSession[]): DayGroup[] {
  const map = new Map<string, { count: number; sample: string }>();
  for (const s of sessions) {
    const key = dateKeyOf(s.starts_at);
    const entry = map.get(key);
    if (entry) entry.count += 1;
    else map.set(key, { count: 1, sample: s.starts_at });
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, { count, sample }]) => ({ key, count, label: formatDateLabel(sample) }));
}

/** A selected day that the search no longer matches falls back to the first matching day. */
export function effectiveDay(selected: string | null, groups: DayGroup[]): string | null {
  return (selected && groups.some((d) => d.key === selected) ? selected : null) ?? groups[0]?.key ?? null;
}

/** Start-time order (then title), the table's default order. */
export const byStartTime = (a: AgendaSession, b: AgendaSession) =>
  a.starts_at.localeCompare(b.starts_at) || a.title.localeCompare(b.title);

export function sessionSortValue(s: AgendaSession, column: 'time' | 'title' | 'location' | 'type') {
  switch (column) {
    case 'time':
      return new Date(s.starts_at).getTime();
    case 'title':
      return s.title.toLowerCase();
    case 'location':
      return (s.location ?? '').toLowerCase();
    case 'type':
      return s.block_type ? (BLOCK_TYPE_LABELS[s.block_type] ?? s.block_type).toLowerCase() : '';
  }
}

// ─── Conflicts (doc 30 validator, deterministic subset; research R1) ───────

export type Conflict =
  | { kind: 'location'; otherId: string; location: string }
  | { kind: 'speaker'; otherId: string; speakerId: string }
  | { kind: 'outside_dates' };

export type ConflictInput = {
  id: string;
  starts_at: string;
  ends_at: string;
  location: string | null;
  speakerIds: string[];
};

export const toConflictInput = (s: AgendaSession): ConflictInput => ({
  id: s.id,
  starts_at: s.starts_at,
  ends_at: s.ends_at,
  location: s.location,
  speakerIds: sessionSpeakerIds(s),
});

const DAY_MS = 24 * 60 * 60 * 1000;

function localDayStart(iso: string) {
  const d = new Date(iso);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * Same location (case- and space-insensitive, non-empty) or same speaker with overlapping
 * times, and sessions outside the event's days (the last day counts as a whole day).
 * Touching sessions don't overlap; sessions with invalid times are skipped. Never blocks.
 */
export function findConflicts(sessions: ConflictInput[], event: EventDates | null): Map<string, Conflict[]> {
  const out = new Map<string, Conflict[]>();
  const add = (id: string, c: Conflict) => out.set(id, [...(out.get(id) ?? []), c]);

  const valid = sessions
    .map((s) => ({ s, start: new Date(s.starts_at).getTime(), end: new Date(s.ends_at).getTime() }))
    .filter((x) => Number.isFinite(x.start) && Number.isFinite(x.end) && x.end > x.start)
    .sort((a, b) => a.start - b.start);

  const sweep = (items: typeof valid, onPair: (a: (typeof valid)[number], b: (typeof valid)[number]) => void) => {
    const active: typeof valid = [];
    for (const cur of items) {
      for (let i = active.length - 1; i >= 0; i--) if (active[i].end <= cur.start) active.splice(i, 1);
      for (const other of active) onPair(other, cur);
      active.push(cur);
    }
  };

  const byLocation = new Map<string, typeof valid>();
  for (const x of valid) {
    const key = (x.s.location ?? '').trim().toLowerCase();
    if (!key) continue;
    byLocation.set(key, [...(byLocation.get(key) ?? []), x]);
  }
  for (const items of byLocation.values())
    sweep(items, (a, b) => {
      add(a.s.id, { kind: 'location', otherId: b.s.id, location: (a.s.location ?? '').trim() });
      add(b.s.id, { kind: 'location', otherId: a.s.id, location: (b.s.location ?? '').trim() });
    });

  const bySpeaker = new Map<string, typeof valid>();
  for (const x of valid)
    for (const id of new Set(x.s.speakerIds)) bySpeaker.set(id, [...(bySpeaker.get(id) ?? []), x]);
  for (const [speakerId, items] of bySpeaker)
    sweep(items, (a, b) => {
      add(a.s.id, { kind: 'speaker', otherId: b.s.id, speakerId });
      add(b.s.id, { kind: 'speaker', otherId: a.s.id, speakerId });
    });

  if (event?.starts_at && event.ends_at) {
    const first = localDayStart(event.starts_at);
    const lastEnd = localDayStart(event.ends_at) + DAY_MS;
    if (Number.isFinite(first) && Number.isFinite(lastEnd))
      for (const x of valid) if (x.start < first || x.end > lastEnd) add(x.s.id, { kind: 'outside_dates' });
  }
  return out;
}

/** Plain-language text for one conflict. */
export function conflictText(
  c: Conflict,
  titleOf: (id: string) => string,
  speakerName: (id: string) => string
): string {
  switch (c.kind) {
    case 'location':
      return `Same location (${c.location}) as “${titleOf(c.otherId)}” at an overlapping time`;
    case 'speaker':
      return `${speakerName(c.speakerId)} is also on “${titleOf(c.otherId)}” at an overlapping time`;
    case 'outside_dates':
      return 'Outside the event’s dates';
  }
}

// ─── Who can do what (Feature 021 FR-034; unchanged) ────────────────────────

export type AgendaRights = { canEditSessions: boolean; canManageBreakouts: boolean };

/**
 * Platform or organisation admins edit sessions; event hosts and organisers also
 * manage breakout people. `null` = the check failed (callers stay read-only).
 */
export async function loadAgendaRights(
  client: SupabaseClient,
  eventId: string,
  isGlobalAdmin: boolean
): Promise<AgendaRights | null> {
  if (isGlobalAdmin) return { canEditSessions: true, canManageBreakouts: true };
  const [orgAdmin, organizer] = await Promise.all([
    client.rpc('is_event_org_admin', { ev_id: eventId }),
    client.rpc('is_event_host_or_organizer', { ev_id: eventId }),
  ]);
  if (orgAdmin.error || organizer.error) return null;
  const canEditSessions = orgAdmin.data === true;
  return { canEditSessions, canManageBreakouts: canEditSessions || organizer.data === true };
}

/** One session's saved rooms and room items (after a save, so new rooms get their ids). */
export async function listSessionRooms(
  client: SupabaseClient,
  sessionId: string
): Promise<{ roomRows: BreakoutRoomRow[]; itemRows: BreakoutRoomItemRow[] } | null> {
  const rooms = await client
    .from('agenda_breakout_rooms')
    .select('id,session_id,name,description,location,facilitator_id,facilitator_name,capacity,display_order')
    .eq('session_id', sessionId)
    .order('display_order');
  if (rooms.error) return null;
  const roomRows = (rooms.data ?? []) as BreakoutRoomRow[];
  if (roomRows.length === 0) return { roomRows, itemRows: [] };
  const items = await client
    .from('agenda_breakout_room_items')
    .select('id,room_id,title,description,starts_at,ends_at,location,display_order')
    .in('room_id', roomRows.map((r) => r.id))
    .order('display_order');
  if (items.error) return null;
  return { roomRows, itemRows: (items.data ?? []) as BreakoutRoomItemRow[] };
}
