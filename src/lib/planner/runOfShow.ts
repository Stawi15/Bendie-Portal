/**
 * Feature 046 — Run of show (pure): one timeline per day with two layers, the Planner
 * agenda and Production. There is no data link between an agenda item and a production
 * session, so they are never nested under each other; only Production's own parallel
 * tracks (`parentProductionId`) are nested under their parent session.
 */

export type Layer = 'agenda' | 'production';
export type LayerFilter = 'both' | Layer;

type AgendaLike = { id: number; date: string | null; startTime: string | null; endTime: string | null; dayLabel: string | null; dayNumber: number | null; title: string; subtitle: string | null; speakers: string | null; mc: string | null; roomName: string | null; trackName: string | null; itemType: string | null; sortOrder: number; readOnly: boolean };
type ProductionLike = { id: number; sessionTitle: string | null; sessionDate: string | null; dayNumber: number | null; startTime: string | null; endTime: string | null; taskType: string | null; trackName: string | null; roomName: string | null; isParallel: boolean; parentProductionId: number | null; sortOrder: number | null; notes: string | null; stageHandNotes: string | null; displayStatus: string | null; status: string | null };

export type Entry = {
  key: string; // `agenda:<id>` | `production:<id>`
  layer: Layer;
  id: number;
  start: string | null; // HH:MM
  end: string | null;
  title: string;
  detail: string; // room · track · type / speakers
  readOnly: boolean;
  internal: boolean; // production notes are for the team only
  status: string | null;
  children: Entry[];
};
export type Day = { date: string | null; label: string; entries: Entry[] };

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);
const joined = (...xs: (string | null | undefined)[]) => xs.filter((x) => x && x.trim()).join(' · ');

export function agendaEntry(a: AgendaLike): Entry {
  return {
    key: `agenda:${a.id}`,
    layer: 'agenda',
    id: a.id,
    start: hhmm(a.startTime),
    end: hhmm(a.endTime),
    title: a.title,
    detail: joined(a.subtitle, a.speakers, a.mc ? `MC ${a.mc}` : null, a.roomName, a.trackName),
    readOnly: a.readOnly,
    internal: false,
    status: null,
    children: [],
  };
}
export function productionEntry(p: ProductionLike): Entry {
  return {
    key: `production:${p.id}`,
    layer: 'production',
    id: p.id,
    start: hhmm(p.startTime),
    end: hhmm(p.endTime),
    title: p.sessionTitle || 'Untitled session',
    detail: joined(p.taskType, p.roomName, p.trackName),
    readOnly: false,
    internal: !!(p.notes?.trim() || p.stageHandNotes?.trim()),
    status: p.displayStatus ?? p.status,
    children: [],
  };
}

const byTime = (a: { start: string | null; title: string }, b: { start: string | null; title: string }) =>
  (a.start ?? '99:99').localeCompare(b.start ?? '99:99') || a.title.localeCompare(b.title);

function matches(e: Entry, q: string) {
  return !q || `${e.title} ${e.detail}`.toLowerCase().includes(q);
}

/** Days in date order (undated last); entries by start time; production tracks nested under their parent. */
export function buildRunOfShow(agenda: AgendaLike[], production: ProductionLike[], layer: LayerFilter, search: string): Day[] {
  const q = search.trim().toLowerCase();
  const days = new Map<string, { label: string | null; entries: Entry[] }>();
  const dayOf = (date: string | null, label: string | null) => {
    const k = date ?? '';
    if (!days.has(k)) days.set(k, { label, entries: [] });
    const d = days.get(k)!;
    if (!d.label && label) d.label = label;
    return d;
  };
  if (layer !== 'production')
    for (const a of agenda) {
      const e = agendaEntry(a);
      if (matches(e, q)) dayOf(a.date, a.dayLabel ?? (a.dayNumber ? `Day ${a.dayNumber}` : null)).entries.push(e);
    }
  if (layer !== 'agenda') {
    const entries = new Map(production.map((p) => [p.id, productionEntry(p)]));
    const shown = new Set(production.filter((p) => matches(entries.get(p.id)!, q) || production.some((c) => c.parentProductionId === p.id && matches(entries.get(c.id)!, q))).map((p) => p.id));
    for (const p of production) {
      if (!shown.has(p.id)) continue;
      const e = entries.get(p.id)!;
      const parent = p.parentProductionId != null ? production.find((x) => x.id === p.parentProductionId) : undefined;
      if (parent && shown.has(parent.id)) entries.get(parent.id)!.children.push(e);
      else dayOf(p.sessionDate, p.dayNumber ? `Day ${p.dayNumber}` : null).entries.push(e);
    }
    for (const e of entries.values()) e.children.sort(byTime);
  }
  return Array.from(days.entries())
    .sort(([a], [b]) => (a || '9999').localeCompare(b || '9999'))
    .map(([date, d]) => ({ date: date || null, label: d.label ?? (date ? '' : 'No date'), entries: d.entries.sort(byTime) }));
}

export const countEntries = (days: Day[]) => days.reduce((n, d) => n + d.entries.reduce((m, e) => m + 1 + e.children.length, 0), 0);
