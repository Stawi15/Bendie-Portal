/**
 * Feature 067c — "Already there": which built rows match a record the event already has
 * (FR-006, research R7). Pure. Nothing is linked or changed: matches are only reported, and
 * matched rows never reach an import (decided 2026-12-14).
 *
 * Existing records arrive as 067b analysis rows (catalog field names); FIELD_MAP translates the
 * destination's import keys to those names, for matching and for listing differences.
 */
import { normaliseForMatch } from '../documentImport';
import { normEmail, normName, type AnalysisRow, type Cell } from '../analysis/match';
import type { ImportDestination } from './destinations';

export type Row = Record<string, string>;
export type Difference = { field: string; current: string; incoming: string };
export type AlreadyThere = { row: Row; recordLabel: string; differences: Difference[] };
export type MatchResult = { newRows: Row[]; already: AlreadyThere[]; unclear: Row[] };

/** Import key → existing-record field (067b catalog names; checklist rows use the import keys). */
export const FIELD_MAP: Record<ImportDestination, Record<string, string>> = {
  participants: { fullName: 'fullName', title: 'title', email: 'email', phone: 'phone' },
  speakers: { full_name: 'fullName', job_title: 'jobTitle', organization: 'organisation' },
  sessions: { title: 'title', starts_at: 'startsAt', ends_at: 'endsAt', location: 'location', block_type: 'blockType', audience: 'audience' },
  flights: { flightType: 'flightType', flightDate: 'flightDate', flightCode: 'flightCode', region: 'region', departureTime: 'departureTime', arrivalTime: 'arrivalTime', stops: 'stops' },
  hotels: {
    accommodationRequired: 'accommodationRequired',
    country: 'country',
    hotelName: 'hotelName',
    roomNumber: 'roomNumber',
    roomingLabel: 'roomingLabel',
    checkInDate: 'checkInDate',
    checkOutDate: 'checkOutDate',
    nightsCount: 'nightsCount',
  },
  vendors: { category: 'category', description: 'description', quantityText: 'quantityText', unit: 'unit' },
  tasks: { task: 'task', category: 'category', priority: 'priority', dueDate: 'dueDate', assignee: 'assignee' },
  checklist: { category: 'category', itemName: 'itemName', quantityText: 'quantityText', specification: 'specification', notes: 'notes', dayNumber: 'dayNumber' },
};

const cellText = (v: Cell | undefined): string => (v === null || v === undefined ? '' : typeof v === 'boolean' ? String(v) : String(v));
const norm = (v: string) => normaliseForMatch(v);
const day = (v: string) => (v.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? '');

type Keyed = { key: (r: Row) => string[]; existingKey: (e: AnalysisRow) => string[]; label: (e: AnalysisRow) => string };

/**
 * Participant names for flights/hotels: the incoming `participant` is an email or a name; the
 * existing records name the passenger. Emails are turned into names through the participants list.
 */
function passengerOf(value: string, participants: AnalysisRow[]): string {
  const v = value.trim();
  if (!v.includes('@')) return normName(v);
  const hits = participants.filter((p) => normEmail(p.cells.email ?? null) === normEmail(v));
  return hits.length === 1 ? normName(hits[0].cells.fullName ?? null) : `email:${normEmail(v)}`;
}

function keyed(dest: ImportDestination, participants: AnalysisRow[]): Keyed {
  const t = (e: AnalysisRow, f: string) => cellText(e.cells[f]);
  switch (dest) {
    case 'flights':
      return {
        key: (r) => [`${passengerOf(r.participant ?? '', participants)}|${norm(r.flightType ?? '')}|${day(r.flightDate ?? '')}`],
        existingKey: (e) => [`${normName(e.cells.passengerName ?? null)}|${norm(t(e, 'flightType'))}|${day(t(e, 'flightDate'))}`],
        label: (e) => `${t(e, 'passengerName')}, ${t(e, 'flightType')} ${t(e, 'flightDate')}`.trim(),
      };
    case 'hotels':
      return {
        key: (r) => [`${passengerOf(r.participant ?? '', participants)}|${day(r.checkInDate ?? '')}`],
        existingKey: (e) => [`${normName(e.cells.passengerName ?? null)}|${day(t(e, 'checkInDate'))}`],
        label: (e) => `${t(e, 'passengerName')}${t(e, 'hotelName') ? `, ${t(e, 'hotelName')}` : ''}`,
      };
    case 'sessions':
      return {
        key: (r) => [`${norm(r.title ?? '')}|${day(r.starts_at ?? '')}`],
        existingKey: (e) => [`${norm(t(e, 'title'))}|${day(t(e, 'startsAt'))}`],
        label: (e) => t(e, 'title'),
      };
    case 'vendors':
      return {
        key: (r) => [`${norm(r.description ?? '')}|${norm(r.category ?? '')}`],
        existingKey: (e) => [`${norm(t(e, 'description'))}|${norm(t(e, 'category'))}`],
        label: (e) => t(e, 'description'),
      };
    case 'tasks':
      return { key: (r) => [norm(r.task ?? '')], existingKey: (e) => [norm(t(e, 'task'))], label: (e) => t(e, 'task') };
    case 'checklist':
      return { key: (r) => [norm(r.itemName ?? '')], existingKey: (e) => [norm(t(e, 'itemName'))], label: (e) => t(e, 'itemName') };
    default:
      return { key: () => [], existingKey: () => [], label: (e) => t(e, 'fullName') };
  }
}

function differences(dest: ImportDestination, row: Row, record: AnalysisRow): Difference[] {
  const out: Difference[] = [];
  for (const [key, field] of Object.entries(FIELD_MAP[dest])) {
    const incoming = (row[key] ?? '').trim();
    if (!incoming) continue;
    const current = cellText(record.cells[field]).trim();
    const same = /date|starts_at|ends_at/i.test(key) ? day(incoming) === day(current) && (!/\d{2}:\d{2}/.test(incoming) || current.includes(incoming.slice(-5))) : norm(incoming) === norm(current);
    if (!same) out.push({ field: key, current, incoming });
  }
  return out;
}

/** Splits a destination's rows into new, already there (with differences) and unclear. */
export function matchGroup(dest: ImportDestination, rows: Row[], existing: AnalysisRow[], participants: AnalysisRow[] = []): MatchResult {
  const out: MatchResult = { newRows: [], already: [], unclear: [] };
  if (!existing.length) return { ...out, newRows: [...rows] };

  // People: email first, then full name (as 067b compare).
  if (dest === 'participants' || dest === 'speakers') {
    const nameField = dest === 'participants' ? 'fullName' : 'full_name';
    const byEmail = new Map<string, AnalysisRow[]>();
    const byName = new Map<string, AnalysisRow[]>();
    for (const e of existing) {
      const em = normEmail(e.cells.email ?? null);
      if (em) byEmail.set(em, [...(byEmail.get(em) ?? []), e]);
      const nm = normName(e.cells.fullName ?? null);
      if (nm) byName.set(nm, [...(byName.get(nm) ?? []), e]);
    }
    for (const row of rows) {
      const em = normEmail(row.email ?? null);
      const emailHits = em ? (byEmail.get(em) ?? []) : [];
      const hits = emailHits.length ? emailHits : (byName.get(normName(row[nameField] ?? null)) ?? []);
      if (hits.length === 1) out.already.push({ row, recordLabel: cellText(hits[0].cells.fullName), differences: differences(dest, row, hits[0]) });
      else if (hits.length > 1) out.unclear.push(row);
      else out.newRows.push(row);
    }
    return out;
  }

  const k = keyed(dest, participants);
  const index = new Map<string, AnalysisRow[]>();
  for (const e of existing) for (const key of k.existingKey(e)) if (key.replace(/\|/g, '')) index.set(key, [...(index.get(key) ?? []), e]);
  for (const row of rows) {
    const hits = k.key(row).flatMap((key) => (key.replace(/\|/g, '') ? (index.get(key) ?? []) : []));
    if (hits.length === 1) out.already.push({ row, recordLabel: k.label(hits[0]), differences: differences(dest, row, hits[0]) });
    else if (hits.length > 1) out.unclear.push(row);
    else out.newRows.push(row);
  }
  return out;
}
