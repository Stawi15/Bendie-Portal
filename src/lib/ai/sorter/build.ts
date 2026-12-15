/**
 * Feature 067c — builds the "Where this goes" groups in the browser (FR-003, FR-004, FR-012a,
 * SC-006). Pure.
 *
 * Sheet rows are built here from the whole sheet (the AI only named columns); sensitive participant
 * columns are added from their headings; rows are matched against the event's records; every
 * column and item ends up in a group or under "Not imported".
 */
import type { AnalysisSheet } from '../analysis/load';
import type { AnalysisRow } from '../analysis/match';
import type { ProposalView } from '../proposals';
import type { SortPayload } from '../shared';
import { DESTINATIONS, PARTICIPANT_LINK_FIELD, isImportDestination, type DestinationKey, type ImportDestination } from './destinations';
import type { NotImported } from './check';
import { matchGroup, type AlreadyThere, type Row } from './match';
import { sensitiveField } from './sensitivePlacement';

export type GroupState = 'to_review' | 'done' | 'cannot' | 'empty';
export type SortGroup = {
  destination: DestinationKey;
  label: string;
  key: string;
  from: string[];
  newRows: Row[];
  already: AlreadyThere[];
  unclear: number;
  missingRequired: number;
  proposalId?: string;
  proposalStatus?: ProposalView['status'];
  state: GroupState;
  notes: string[];
};
export type SortInput = {
  payload: SortPayload;
  /** Prefix for group keys (the message), so "done" belongs to one card. */
  keyPrefix: string;
  /** Sheets of this conversation (shared columns, plus the placeable sensitive cells in memory). */
  sheets: AnalysisSheet[];
  /** Names of the sheets attached with the question; with the sheets this sort placed, the only ones listed. */
  sheetsInTurn?: string[];
  /** Existing records per destination (067b analysis rows; checklist in import keys). */
  existing: Partial<Record<ImportDestination, AnalysisRow[]>>;
  /** Destinations whose list couldn't be loaded, or that the organiser can view but not manage. */
  cannotAdd: DestinationKey[];
  proposals: ProposalView[];
  done: Set<string>;
};
export type SortResult = { groups: SortGroup[]; notImported: NotImported[]; leftOut: number; placedSensitive: string[]; blankedIds: number };

const TEXT_SOURCE = 'the text';
const sheetKey = (name: string, tab: string) => `${name.toLowerCase()}|${tab.toLowerCase()}`;

/** Rows from one sheet for one destination and set. */
function sheetRows(input: SortInput, sheet: AnalysisSheet, dest: ImportDestination, set: 1 | 2): { rows: Row[]; missing: number; sensitive: string[] } {
  const { payload } = input;
  const placed = payload.columns.filter((c) => c.destination === dest && c.set === set && sheetKey(c.sheet, c.tab) === sheetKey(sheet.catalog.name, sheet.catalog.tab));
  if (!placed.length) return { rows: [], missing: 0, sensitive: [] };
  const constants = payload.constants.filter((c) => c.destination === dest && c.set === set);
  const d = DESTINATIONS.find((x) => x.key === dest)!;
  // Flights and hotels name the participant: the sheet's email column (else name) placed on participants.
  const link =
    (dest === 'flights' || dest === 'hotels') && !placed.some((p) => p.field === PARTICIPANT_LINK_FIELD)
      ? (payload.columns.find((c) => c.destination === 'participants' && c.field === 'email' && sheetKey(c.sheet, c.tab) === sheetKey(sheet.catalog.name, sheet.catalog.tab)) ??
        payload.columns.find((c) => c.destination === 'participants' && c.field === 'fullName' && sheetKey(c.sheet, c.tab) === sheetKey(sheet.catalog.name, sheet.catalog.tab)))
      : undefined;
  const sens = dest === 'participants' && set === 1 ? sheet.sensitive : undefined;
  const sensMap = sens ? Object.keys(sens[0] ?? {}).map((h) => [h, sensitiveField(h)] as const).filter((x): x is readonly [string, NonNullable<ReturnType<typeof sensitiveField>>] => !!x[1]) : [];
  const required = d.fields.filter((f) => f.required).map((f) => f.key);
  const rows: Row[] = [];
  let missing = 0;
  sheet.rows.forEach((r, i) => {
    const row: Row = {};
    for (const p of placed) {
      const v = r.cells[p.column];
      const text = v === null || v === undefined ? '' : String(v).trim();
      if (text) row[p.field] = text;
    }
    if (!Object.keys(row).length) return; // nothing for this destination on this row
    if (link) {
      const v = r.cells[link.column];
      if (v !== null && v !== undefined && String(v).trim()) row[PARTICIPANT_LINK_FIELD] = String(v).trim();
    }
    for (const c of constants) row[c.field] = c.value;
    for (const [heading, field] of sensMap) {
      const v = sens?.[i]?.[heading]?.trim();
      if (v) row[field] = v;
    }
    if (required.some((k) => !row[k])) {
      missing += 1;
      return;
    }
    rows.push(row);
  });
  return { rows, missing, sensitive: sensMap.map(([h]) => h) };
}

export function buildSortGroups(input: SortInput): SortResult {
  const { payload } = input;
  const notImported: NotImported[] = [...payload.notImported];
  const listed = (what: string) => notImported.some((n) => n.what.toLowerCase() === what.toLowerCase());
  const placedSensitive = new Set<string>();
  const byDest = new Map<DestinationKey, { rows: Row[]; from: Set<string>; missing: number }>();
  const add = (dest: DestinationKey, rows: Row[], from: string, missing: number) => {
    const g = byDest.get(dest) ?? { rows: [], from: new Set<string>(), missing: 0 };
    g.rows.push(...rows);
    if (rows.length || missing) g.from.add(from);
    g.missing += missing;
    byDest.set(dest, g);
  };

  // Sheets: every placed (destination, set) pair; then every column that went nowhere.
  const inTurn = new Set((input.sheetsInTurn ?? []).map((n) => n.toLowerCase()));
  for (const sheet of input.sheets) {
    const mine = payload.columns.filter((c) => sheetKey(c.sheet, c.tab) === sheetKey(sheet.catalog.name, sheet.catalog.tab));
    // A sheet from earlier in the conversation that this sort didn't use isn't part of this answer.
    if (!mine.length && !inTurn.has(sheet.catalog.name.toLowerCase())) continue;
    const pairs = [...new Set(mine.map((c) => `${c.destination}|${c.set}`))];
    for (const pair of pairs) {
      const [dest, set] = pair.split('|') as [ImportDestination, string];
      const out = sheetRows(input, sheet, dest, set === '2' ? 2 : 1);
      out.sensitive.forEach((h) => placedSensitive.add(h));
      add(dest, out.rows, sheet.catalog.name, out.missing);
    }
    const used = new Set(mine.map((c) => c.column.toLowerCase()));
    for (const f of sheet.catalog.fields) if (!used.has(f.name.toLowerCase()) && !listed(f.name)) notImported.push({ what: f.name, reason: 'Copilot didn’t place it' });
    for (const h of sheet.catalog.withheld.unticked) if (!listed(h)) notImported.push({ what: h, reason: 'not shared with Copilot (tick it and ask again)' });
    const hasParticipants = mine.some((c) => c.destination === 'participants');
    for (const h of sheet.catalog.withheld.sensitive) {
      if (hasParticipants && sensitiveField(h) && placedSensitive.has(h)) continue;
      if (!listed(h)) notImported.push({ what: h, reason: 'sensitive, not imported' });
    }
  }

  // Text: checked items, as they are.
  for (const [dest, rows] of Object.entries(payload.importItems) as [ImportDestination, Row[]][]) {
    const d = DESTINATIONS.find((x) => x.key === dest)!;
    const required = d.fields.filter((f) => f.required).map((f) => f.key);
    const complete = rows.filter((r) => required.every((k) => r[k]));
    add(dest, complete, TEXT_SOURCE, rows.length - complete.length);
  }

  const proposalById = new Map(input.proposals.map((p) => [p.id, p]));
  const participantsRows = input.existing.participants ?? [];
  const groups: SortGroup[] = [];
  for (const d of DESTINATIONS) {
    const g = byDest.get(d.key);
    const proposalId = (payload.proposalIds as Partial<Record<DestinationKey, string>>)[d.key];
    const proposal = proposalId ? proposalById.get(proposalId) : undefined;
    const refused = payload.cannot.includes(d.key);
    if (!g && !proposalId && !refused) continue;
    const key = `${input.keyPrefix}:${d.key}`;
    const matched = g && isImportDestination(d.key) ? matchGroup(d.key, g.rows, input.existing[d.key] ?? [], participantsRows) : { newRows: g?.rows ?? [], already: [], unclear: [] };
    const from = [...(g?.from ?? [])];
    if (proposalId && !from.includes(TEXT_SOURCE)) from.push(TEXT_SOURCE);
    const cannot = refused || input.cannotAdd.includes(d.key);
    const importDone = !matched.newRows.length || input.done.has(key);
    const proposalDone = !proposal || proposal.status === 'applied' || proposal.status === 'rejected' || proposal.status === 'undone';
    const nothing = !matched.newRows.length && !proposal;
    const state: GroupState = cannot ? 'cannot' : nothing ? 'empty' : importDone && proposalDone ? 'done' : 'to_review';
    groups.push({
      destination: d.key,
      label: d.label,
      key,
      from,
      newRows: matched.newRows,
      already: matched.already,
      unclear: matched.unclear.length,
      missingRequired: g?.missing ?? 0,
      ...(proposalId ? { proposalId, proposalStatus: proposal?.status } : {}),
      state,
      notes: [],
    });
  }

  // Flights and hotels look participants up: import the new participants first.
  const people = groups.find((g) => g.destination === 'participants');
  if (people && people.newRows.length && people.state === 'to_review') {
    for (const g of groups) if ((g.destination === 'flights' || g.destination === 'hotels') && g.state === 'to_review') g.notes.push('Import participants first');
  }
  for (const g of groups) {
    if (g.unclear) notImported.push({ what: `${g.unclear} ${g.label.toLowerCase()}`, reason: 'unclear match: more than one existing record fits' });
  }
  return { groups, notImported, leftOut: payload.leftOut, placedSensitive: [...placedSensitive], blankedIds: payload.blankedIds };
}

/** The history line's destinations (names only). */
export const sortDestinations = (r: SortResult) => r.groups.map((g) => g.destination);
