/**
 * Feature 067b — loads the rows a plan runs on, in the browser, with the organiser's own
 * access (FR-002, FR-012). Planner lists come through the same GET routes their pages use
 * (each resolves the Planner capability); Sessions and Speakers through the caller's Supabase
 * client (RLS). The client is passed in, never created here (Constitution II). Lists are
 * loaded per question, never cached, so a change of access applies to the next question.
 *
 * Sensitive fields (passport, dietary requirements, gender) and free-text notes are never
 * copied into analysis rows.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SheetAttachment } from '../attachments';
import { utcIsoToZonedLocal } from '../../eventTimeZone';
import { buildParticipantLogistics, fetchLogisticsLists, participantTravelGaps } from '../../planner/participants';
import { LIST_CATALOG, type ListKey, type SheetCatalog } from './catalog';
import type { AnalysisRow, Cell } from './match';
import type { SourceRef } from './plan';
import { sensitiveField } from '../sorter/sensitivePlacement';

export class ListUnavailableError extends Error {
  constructor(public list: ListKey | 'checklist') {
    super(`You can’t see ${list === 'checklist' ? 'Checklist' : LIST_CATALOG[list].label} for this event.`);
  }
}

/** A sheet attached in this conversation, kept in browser memory: shared columns only. */
/**
 * 067c: `sensitive` holds, per row (same order as `rows`), only the withheld sensitive columns the
 * sorter may place on participants (passport, dietary, gender; see sensitivePlacement). Browser
 * memory only: never sent anywhere, never used by analysis.
 */
export type AnalysisSheet = { catalog: SheetCatalog; rows: AnalysisRow[]; sensitive?: Record<string, string>[] };

/**
 * Builds the analysis copy of a sheet from its parsed tab and the 067a summary: only the
 * columns the summary shares (ticked, not sensitive, heading not removed) are kept.
 */
export function analysisSheetFrom(tab: { headers: string[]; rows: Record<string, string>[]; rowNumbers?: number[] }, summary: SheetAttachment): AnalysisSheet {
  const shared = new Set(summary.columns.map((c) => c.heading));
  const cols = tab.headers.map((h) => ({ h, heading: h.slice(0, 80) })).filter((c) => shared.has(c.heading));
  const rows = tab.rows.slice(0, 5_000).map((r, i) => ({ id: String(tab.rowNumbers?.[i] ?? i + 2), cells: Object.fromEntries(cols.map((c) => [c.heading, r[c.h] ?? ''])) as Record<string, Cell> }));
  const withheldSensitive = new Set(summary.withheld.sensitive);
  const placeable = tab.headers.filter((h) => withheldSensitive.has(h.slice(0, 80)) && sensitiveField(h));
  const sensitive = placeable.length ? tab.rows.slice(0, 5_000).map((r) => Object.fromEntries(placeable.map((h) => [h.slice(0, 80), String(r[h] ?? '')]))) : undefined;
  return {
    ...(sensitive ? { sensitive } : {}),
    catalog: {
      kind: 'sheet',
      name: summary.name,
      tab: summary.tab,
      rows: rows.length,
      fields: summary.columns.map((c) => ({ name: c.heading, type: c.type, label: c.heading })),
      withheld: { sensitive: summary.withheld.sensitive, unticked: summary.withheld.unticked.filter((u) => u !== '(heading removed)') },
    },
    rows,
  };
}

/** 067c: `canManage` is filled with each Planner list's "can manage" capability as it loads. */
export type LoadContext = { eventId: string; client: SupabaseClient; sheets: AnalysisSheet[]; signal?: AbortSignal; canManage?: Map<string, boolean> };

async function plannerList<T>(ctx: LoadContext, list: ListKey | 'checklist', path: string, key: string): Promise<T[]> {
  const res = await fetch(`/api/events/${ctx.eventId}/${path}`, { signal: ctx.signal, cache: 'no-store' });
  if (!res.ok) throw new ListUnavailableError(list);
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const cap = json?.capability as { canView?: boolean; canManage?: boolean } | undefined;
  if (!json || !Array.isArray(json[key]) || cap?.canView === false) throw new ListUnavailableError(list);
  ctx.canManage?.set(list, cap?.canManage !== false);
  return json[key] as T[];
}

type ChecklistRow = { id: number; category: string; itemName: string; quantityText: string | null; specification: string | null; notes: string | null; dayNumber: number | null };

/** 067c: the event's Planner checklist (import keys), for the sorter's "Already there". */
export async function loadChecklist(ctx: LoadContext): Promise<AnalysisRow[]> {
  return (await plannerList<ChecklistRow>(ctx, 'checklist', 'planner-checklist', 'items')).map((c) => ({
    id: String(c.id),
    cells: { category: c.category, itemName: c.itemName, quantityText: c.quantityText, specification: c.specification, notes: c.notes, dayNumber: c.dayNumber },
  }));
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

type Participant = { id: number; fullName: string; title: string | null; email: string | null; phone: string | null; linkedAt: string | null };
type Flight = { id: number; passengerName: string; flightType: string | null; flightCode: string | null; region: string | null; flightDate: string | null; departureTime: string | null; arrivalTime: string | null; stops: string | null; marked: boolean };
type Hotel = { id: number; passengerName: string; country: string | null; hotelName: string | null; roomNumber: number | null; roomingLabel: string | null; accommodationRequired: boolean; checkInDate: string | null; checkOutDate: string | null; nightsCount: number | null };
type Movement = {
  id: number;
  movementName: string;
  movementDate: string;
  route: string;
  vehicles?: { id: number; vehicleType: string | null; vehicleNo: number | null; maxCapacity: number | null; occupancy: number | null; route: string | null; assignments?: { id: number; passengerName: string; boarded: boolean }[] }[];
};
type Vendor = { id: number; category: string; description: string; quantityText: string | null; unit: string | null; isPacked: boolean; isLoaded: boolean; isOnSite: boolean };
type Task = { taskId: number; taskCode: string; task: string; category: string | null; status: string; priority: string; dueDate: string | null; assignedProfileName: string | null };

export async function loadList(ctx: LoadContext, list: ListKey): Promise<AnalysisRow[]> {
  switch (list) {
    case 'participants': {
      const [people, logistics] = await Promise.all([
        plannerList<Participant>(ctx, list, 'planner-people', 'participants'),
        fetchLogisticsLists(ctx.eventId, { signal: ctx.signal, cache: 'no-store' }),
      ]);
      const info = buildParticipantLogistics(logistics.flights, logistics.hotels, logistics.movements);
      return people.map((p) => {
        const gaps = participantTravelGaps(info.get(p.id));
        // When the travel lists couldn't be read, "has flight" etc. are unknown, not "no".
        const known = !logistics.failed;
        return {
          id: String(p.id),
          cells: { fullName: p.fullName, title: p.title, email: p.email, phone: p.phone, hasFlight: known ? !gaps.flight : null, hasHotel: known ? !gaps.hotel : null, hasTransport: known ? !gaps.transport : null, addedAt: p.linkedAt?.slice(0, 10) ?? null },
        };
      });
    }
    case 'flights':
      return (await plannerList<Flight>(ctx, list, 'planner-logistics/flights', 'flights')).map((f) => ({
        id: String(f.id),
        cells: { passengerName: f.passengerName, flightType: f.flightType, flightCode: f.flightCode, region: f.region, flightDate: f.flightDate, departureTime: f.departureTime, arrivalTime: f.arrivalTime, stops: f.stops, confirmed: f.marked },
      }));
    case 'hotels':
      return (await plannerList<Hotel>(ctx, list, 'planner-logistics/hotels', 'bookings')).map((h) => ({
        id: String(h.id),
        cells: { passengerName: h.passengerName, country: h.country, hotelName: h.hotelName, roomNumber: h.roomNumber, roomingLabel: h.roomingLabel, accommodationRequired: h.accommodationRequired, checkInDate: h.checkInDate, checkOutDate: h.checkOutDate, nightsCount: h.nightsCount },
      }));
    case 'transport':
      return (await plannerList<Movement>(ctx, list, 'planner-logistics/ground-transport/movements', 'movements')).flatMap((m) =>
        (m.vehicles ?? []).flatMap((v) =>
          (v.assignments ?? []).map((a) => ({
            id: String(a.id),
            cells: { passengerName: a.passengerName, movementName: m.movementName, movementDate: m.movementDate, route: v.route || m.route, vehicleType: v.vehicleType, vehicleNo: v.vehicleNo, vehicleCapacity: v.maxCapacity, vehicleOccupancy: v.occupancy, boarded: a.boarded },
          }))
        )
      );
    case 'vendors':
      return (await plannerList<Vendor>(ctx, list, 'planner-vendors', 'items')).map((v) => ({
        id: String(v.id),
        cells: { category: v.category, description: v.description, quantityText: v.quantityText, unit: v.unit, packed: v.isPacked, loaded: v.isLoaded, onSite: v.isOnSite },
      }));
    case 'tasks': {
      const now = today();
      return (await plannerList<Task>(ctx, list, 'planner-tasks', 'tasks')).map((t) => ({
        id: String(t.taskId),
        cells: {
          taskCode: t.taskCode,
          task: t.task,
          category: t.category,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate,
          assignee: t.assignedProfileName,
          overdue: !!t.dueDate && t.dueDate.slice(0, 10) < now && t.status !== 'Completed',
        },
      }));
    }
    case 'sessions':
    case 'speakers':
      return loadProgramme(ctx, list);
  }
}

type SessionRow = { id: string; title: string | null; starts_at: string | null; ends_at: string | null; location: string | null; block_type: string | null; audience: string | null; facilitator_id: string | null; agenda_session_speakers: { facilitator_id: string }[] | null };

async function loadProgramme(ctx: LoadContext, list: 'sessions' | 'speakers'): Promise<AnalysisRow[]> {
  const [ev, sessions, speakers] = await Promise.all([
    ctx.client.from('events').select('timezone').eq('id', ctx.eventId).maybeSingle(),
    ctx.client
      .from('agenda_sessions')
      .select('id,title,starts_at,ends_at,location,block_type,audience,facilitator_id,agenda_session_speakers(facilitator_id)')
      .eq('event_id', ctx.eventId)
      .order('starts_at')
      .range(0, 4999),
    list === 'speakers' ? ctx.client.from('facilitators').select('id,full_name,job_title,organization,bio,avatar_url').eq('event_id', ctx.eventId).order('display_order').range(0, 4999) : Promise.resolve({ data: [], error: null }),
  ]);
  if (sessions.error || speakers.error) throw new ListUnavailableError(list);
  const tz = (ev.data as { timezone?: string } | null)?.timezone || 'Africa/Nairobi';
  const rows = (sessions.data ?? []) as unknown as SessionRow[];
  const speakersOf = (s: SessionRow) => new Set([...(s.agenda_session_speakers ?? []).map((x) => x.facilitator_id), ...(s.facilitator_id ? [s.facilitator_id] : [])]);
  if (list === 'sessions') {
    // Times in the event's own time zone, so "on the 14th" means the venue's 14th.
    const local = (iso: string | null) => (iso ? utcIsoToZonedLocal(iso, tz).replace('T', ' ') || null : null);
    return rows.map((s) => ({
      id: s.id,
      cells: { title: s.title, startsAt: local(s.starts_at), endsAt: local(s.ends_at), location: s.location, blockType: s.block_type, audience: s.audience, speakerCount: speakersOf(s).size },
    }));
  }
  const count = new Map<string, number>();
  for (const s of rows) for (const id of speakersOf(s)) count.set(id, (count.get(id) ?? 0) + 1);
  type Speaker = { id: string; full_name: string | null; job_title: string | null; organization: string | null; bio: string | null; avatar_url: string | null };
  return ((speakers.data ?? []) as Speaker[]).map((f) => ({
    id: f.id,
    cells: { fullName: f.full_name, jobTitle: f.job_title, organisation: f.organization, hasBio: !!f.bio?.trim(), hasPhoto: !!f.avatar_url?.trim(), sessionCount: count.get(f.id) ?? 0 },
  }));
}

/** Loads the rows of every source a plan uses, once each. */
export async function loadPlanSources(ctx: LoadContext, refs: SourceRef[]): Promise<Map<string, AnalysisRow[]>> {
  const out = new Map<string, AnalysisRow[]>();
  for (const ref of refs) {
    const key = sourceKey(ref);
    if (out.has(key)) continue;
    if (ref.kind === 'sheet') {
      const name = ref.name.toLowerCase();
      const matches = ctx.sheets.filter((s) => s.catalog.name.toLowerCase() === name && (!ref.tab || s.catalog.tab.toLowerCase() === ref.tab.toLowerCase()));
      const hit = matches[matches.length - 1];
      if (!hit) throw new Error('sheet_missing');
      out.set(key, hit.rows);
    } else out.set(key, await loadList(ctx, ref.list));
  }
  return out;
}

export const sourceKey = (ref: SourceRef) => (ref.kind === 'list' ? `list:${ref.list}` : `sheet:${ref.name.toLowerCase()}`);
