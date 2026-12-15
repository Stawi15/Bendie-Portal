/**
 * Feature 067c — the check every sort_material call must pass (FR-005, FR-006, FR-014). Pure.
 *
 * Only allowed destinations and fields; sheet columns only by name and only when shared; values
 * from text only when they can be found in the source; constants only for fixed-choice fields.
 * Refused parts go to "Not imported" with a reason, never silently dropped (SC-006).
 */
import { cleanString } from '../attachments';
import { isInjection } from '../attachmentGuard';
import { dateFound, normaliseForMatch } from '../documentImport';
import { groundedShare, GROUNDED } from '../proposals';
import { findSource, type Catalog, type SheetCatalog } from '../analysis/catalog';
import { safeIntro } from '../analysis/plan';
import { destination, FIXED_CHOICES, isImportDestination, type Destination, type DestinationField, type DestinationKey, type ImportDestination } from './destinations';

export type ColumnPlacement = { sheet: string; tab: string; column: string; destination: ImportDestination; field: string; set: 1 | 2 };
export type Constant = { destination: ImportDestination; set: 1 | 2; field: string; value: string };
export type NotImported = { what: string; reason: string };
export type SpeakerChange = { name: string } & Partial<Record<'bio' | 'job_title' | 'organization', string>>;

export type CheckedSort = {
  intro: string;
  columns: ColumnPlacement[];
  constants: Constant[];
  importItems: Partial<Record<ImportDestination, Record<string, string>[]>>;
  proposalItems: {
    event_details?: Record<string, string>;
    speakers?: SpeakerChange[];
    faqs?: Array<{ question: string; answer: string; section?: string }>;
  };
  notImported: NotImported[];
  /** Values dropped because they could not be found in the source text. */
  leftOut: number;
};
export type SortCheck = { ok: true; sort: CheckedSort } | { ok: false; reason: string };
export type SortContext = {
  /** 067b catalog: the sheets attached in this conversation (names, types, withheld names). */
  catalog: Catalog;
  planner: boolean;
  /** The organiser's messages and this turn's shared document and pasted text (cleaned). */
  source: string;
  /** The organiser's question, for safeIntro. */
  question: string;
  /** Names of the event's existing speakers (for the existing/new split). */
  speakers: string[];
};

/**
 * A request to place material in the event ("Where does this go?", "add these to the event",
 * "sort this"). With material attached or shared earlier, such a request must end in
 * sort_material: a reply that only describes the attachment gets one forced retry.
 */
export const SORT_REQUEST =
  /\b(where (does|do|should|would|will) (this|these|it|they|all (of )?this|everything|each)\b[^?]*\b(go|belong|fit)|(sort|file|import|place|organi[sz]e) (this|these|it|them|all (of )?(this|these|it))|(add|put|load) (this|these|it|them|all (of )?(this|these|it))\b[^.?]*\b(event|in|into|to))/i;

export const SORT_LIMITS = { columns: 60, constants: 10, items: 200, notPlaced: 30, text: 120, intro: 300 } as const;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, max: number = SORT_LIMITS.text) => (typeof v === 'string' ? cleanString(v, max).trim() : '');
const setOf = (v: unknown): 1 | 2 => (v === 2 || v === '2' ? 2 : 1);

/** Resolves a field by key or label, case-insensitively. */
/** "full_name", "Full name" and "fullName" are the same field. */
const fieldKey = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');

export function resolveField(d: Destination, raw: string): DestinationField | 'sensitive' | null {
  const n = fieldKey(raw.trim());
  if (!n) return null;
  if (d.browserOnly.some((k) => fieldKey(k) === n)) return 'sensitive';
  return d.fields.find((f) => fieldKey(f.key) === n) ?? d.fields.find((f) => fieldKey(f.label) === n) ?? null;
}

const SENSITIVE_WORDS = /\b(passport|national id|id number|dietary|diet|allerg|gender|sex|emergency|medical|health)/i;

/** Is a text value found in the source? Dates and times by day and time; text by its words. */
export function grounded(value: string, source: string, normSource: string = ` ${normaliseForMatch(source)} `): boolean {
  const v = value.trim();
  if (!v) return false;
  if (/^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2})?$/.test(v)) return dateFound(v, source);
  const t = v.match(/^(\d{1,2}):(\d{2})$/);
  if (t) {
    const h = String(Number(t[1]));
    return [`${t[1]}:${t[2]}`, `${h}:${t[2]}`, `${t[1]}.${t[2]}`, `${h}.${t[2]}`].some((x) => source.includes(x));
  }
  const n = normaliseForMatch(v);
  if (!n) return false;
  if (normSource.includes(` ${n} `)) return true;
  // Long text (a bio, an answer) may be lightly reworded: most of its words must be in the source.
  return n.split(' ').length >= 6 && groundedShare(v, source) >= GROUNDED;
}

const sameName = (a: string, b: string) => normaliseForMatch(a) === normaliseForMatch(b);

export function checkSort(raw: unknown, ctx: SortContext): SortCheck {
  if (!isObj(raw)) return { ok: false, reason: 'sort_material needs an object with intro, columns, items and notPlaced.' };
  const notImported: NotImported[] = [];
  const unknown = new Map<string, Destination>();
  const note = (what: string, reason: string) => {
    if (notImported.length < 60 && !notImported.some((x) => x.what === what && x.reason === reason)) notImported.push({ what: what.slice(0, SORT_LIMITS.text), reason });
  };
  const normSource = ` ${normaliseForMatch(ctx.source)} `;
  let leftOut = 0;
  let cut = 0;

  const usable = (key: string, what: string): Destination | null => {
    const d = destination(key);
    if (!d) {
      note(what, 'not a place Copilot can import to');
      return null;
    }
    if (d.planner && !ctx.planner) {
      note(d.label, 'this event isn’t linked to Bendie Planner');
      return null;
    }
    return d;
  };

  // --- Sheet columns: names only, shared columns only. ---------------------------------------
  const columns: ColumnPlacement[] = [];
  const rawColumns = Array.isArray(raw.columns) ? raw.columns : [];
  cut += Math.max(0, rawColumns.length - SORT_LIMITS.columns);
  // Some models name the sheet once for the whole call, or not at all when only one is attached.
  const onlySheet = ctx.catalog.sources.filter((x) => x.kind === 'sheet');
  const defaultSheet = str(raw.sheet) || (onlySheet.length === 1 ? (onlySheet[0] as SheetCatalog).name : '');
  const defaultTab = str(raw.tab);
  for (const c of rawColumns.slice(0, SORT_LIMITS.columns)) {
    if (!isObj(c)) continue;
    const sheetName = str(c.sheet) || defaultSheet;
    const tab = str(c.tab) || (str(c.sheet) ? '' : defaultTab);
    const column = str(c.column);
    if (!sheetName || !column) continue;
    const sheet = findSource(ctx.catalog, { kind: 'sheet', name: sheetName, ...(tab ? { tab } : {}) }) as SheetCatalog | null;
    // A placement naming something that isn't an attached sheet (often a document's name) is the
    // model's mistake, not something the organiser can act on: dropped without a note.
    if (!sheet || sheet.kind !== 'sheet') continue;
    const lower = column.toLowerCase();
    const shared = sheet.fields.find((f) => f.name.toLowerCase() === lower);
    // Withheld columns are the browser's to place or list (sensitive) or the organiser's to tick.
    if (!shared) {
      if (!sheet.withheld.sensitive.some((h) => h.toLowerCase() === lower) && !sheet.withheld.unticked.some((h) => h.toLowerCase() === lower)) note(column, 'not a column of the sheet');
      continue;
    }
    const d = usable(str(c.destination), shared.name);
    if (!d) continue;
    if (!isImportDestination(d.key)) {
      note(shared.name, `${d.label} come from text, not sheet columns`);
      continue;
    }
    const f = resolveField(d, str(c.field));
    if (f === 'sensitive') {
      note(shared.name, 'sensitive, never placed by Copilot');
      continue;
    }
    if (!f) {
      note(shared.name, `${d.label} has no field “${str(c.field)}”`);
      unknown.set(d.key, d);
      continue;
    }
    const set = setOf(c.set);
    if (columns.some((x) => x.destination === d.key && x.set === set && x.field === f.key)) {
      note(shared.name, `${d.label} already has a column for ${f.label}`);
      continue;
    }
    if (columns.some((x) => x.sheet === sheet.name && x.column === shared.name && x.destination === d.key && x.set === set)) continue;
    columns.push({ sheet: sheet.name, tab: sheet.tab, column: shared.name, destination: d.key, field: f.key, set });
  }

  // --- Constants: fixed-choice fields only. ---------------------------------------------------
  const constants: Constant[] = [];
  for (const c of (Array.isArray(raw.constants) ? raw.constants : []).slice(0, SORT_LIMITS.constants)) {
    if (!isObj(c)) continue;
    const d = destination(str(c.destination));
    if (!d || !isImportDestination(d.key) || (d.planner && !ctx.planner)) continue;
    const choices = FIXED_CHOICES[d.key];
    const f = d.fields.find((x) => x.key.toLowerCase() === str(c.field).toLowerCase());
    const value = str(c.value).toLowerCase();
    if (!f || !choices?.[f.key]?.includes(value)) {
      note(`${d.label}: ${str(c.field) || 'a fixed value'}`, 'not a fixed choice Copilot can set');
      continue;
    }
    const set = setOf(c.set);
    if (!constants.some((x) => x.destination === d.key && x.set === set && x.field === f.key)) constants.push({ destination: d.key, set, field: f.key, value });
  }

  // --- Items from text: allowed fields, grounded values. --------------------------------------
  const importItems: CheckedSort['importItems'] = {};
  const proposalItems: CheckedSort['proposalItems'] = {};
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  cut += Math.max(0, rawItems.length - SORT_LIMITS.items);
  for (const it of rawItems.slice(0, SORT_LIMITS.items)) {
    if (!isObj(it) || !isObj(it.values)) continue;
    const key = str(it.destination);
    const d = usable(key, key || 'An item');
    if (!d) continue;
    const values: Record<string, string> = {};
    for (const [k, v] of Object.entries(it.values)) {
      const f = resolveField(d, k);
      if (f === 'sensitive' || (!f && SENSITIVE_WORDS.test(k))) {
        note(`${d.label}: ${k}`, 'sensitive, not read');
        continue;
      }
      if (!f) {
        note(`${d.label}: ${k}`, `${d.label} has no such field`);
        unknown.set(d.key, d);
        continue;
      }
      const value = str(v, f.max);
      if (!value) continue;
      if (isInjection(value) || !grounded(value, ctx.source, normSource)) {
        leftOut++;
        continue;
      }
      values[f.key] = value;
    }
    if (!Object.keys(values).length) continue;

    if (d.key === 'event_details') {
      proposalItems.event_details = { ...(proposalItems.event_details ?? {}), ...values };
    } else if (d.key === 'faqs') {
      if (values.question && values.answer) (proposalItems.faqs ??= []).push({ question: values.question, answer: values.answer, ...(values.section ? { section: values.section } : {}) });
      else leftOut++;
    } else if (d.key === 'speakers' && values.full_name && ctx.speakers.some((n) => sameName(n, values.full_name))) {
      const change: SpeakerChange = { name: values.full_name };
      for (const f of ['bio', 'job_title', 'organization'] as const) if (values[f]) change[f] = values[f];
      if (Object.keys(change).length > 1) (proposalItems.speakers ??= []).push(change);
    } else if (isImportDestination(d.key)) {
      (importItems[d.key] ??= []).push(values);
    }
  }

  // --- What the model couldn't place. ---------------------------------------------------------
  const rawNot = Array.isArray(raw.notPlaced) ? raw.notPlaced : [];
  for (const n of rawNot.slice(0, SORT_LIMITS.notPlaced)) {
    if (!isObj(n)) continue;
    const what = str(n.what);
    if (what && !isInjection(what)) note(what, str(n.reason) || 'Copilot couldn’t place it');
  }
  if (cut) note(`${cut} more`, 'too many at once; ask again for the rest');

  const placed = columns.length || Object.keys(importItems).length || Object.keys(proposalItems).length;
  const anything = placed || notImported.length || leftOut;
  // Nothing placed only because field names were wrong: send it back to be corrected.
  if (!anything || (!placed && unknown.size)) {
    // Say which field names were wrong and what they can be, so the next call can be corrected.
    const fields = [...unknown.values()].map((d) => `${d.key}: ${d.fields.map((f) => f.key).join(', ')}`).join('; ');
    return {
      ok: false,
      reason: `Nothing was placed. ${notImported.length ? `Not usable: ${notImported.slice(0, 8).map((n) => `${n.what} (${n.reason})`).join('; ')}. ` : ''}${fields ? `Use these field names exactly: ${fields}. ` : ''}Place sheet columns or text values in the destinations listed, or list what can’t be placed in notPlaced.`,
    };
  }
  return {
    ok: true,
    sort: { intro: safeIntro(str(raw.intro, SORT_LIMITS.intro), ctx.question), columns, constants, importItems, proposalItems, notImported, leftOut },
  };
}

/** Usage record name: the destinations, never values (FR-016). */
export function sortUsageName(sort: Pick<CheckedSort, 'columns' | 'importItems'> & { proposalItems?: CheckedSort['proposalItems']; proposalIds?: Partial<Record<string, string>> }): string {
  const keys = new Set<DestinationKey>([
    ...sort.columns.map((c) => c.destination),
    ...(Object.keys(sort.importItems) as DestinationKey[]),
    ...(Object.keys(sort.proposalItems ?? {}) as DestinationKey[]),
    ...(Object.keys(sort.proposalIds ?? {}) as DestinationKey[]),
  ]);
  return `sort_material:${[...keys].map((k) => k.slice(0, 4)).join(',') || 'none'}`.slice(0, 40);
}

/** The line kept in history for a sort answer (destinations only; the orchestrator strips it). */
export const SORT_MARK = '[sorted:';
export const sortHistoryLine = (destinations: string[]) => `${SORT_MARK} ${destinations.join(', ') || 'nothing placed'}]`;
export const withoutSortLine = (text: string) => {
  const at = text.indexOf(SORT_MARK);
  return at < 0 ? text : text.slice(0, at).trim();
};

/**
 * A sort the model wrote out as text ("sort_material({…})" or a bare JSON object with columns or
 * items) instead of calling the tool. Returns the words before it as the intro, or null.
 */
export function writtenSort(text: string): { intro: string; args: Record<string, unknown> } | null {
  const named = text.indexOf('sort_material');
  const start = text.indexOf('{', named < 0 ? 0 : named);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) {
      try {
        const parsed = JSON.parse(text.slice(start, i + 1)) as unknown;
        if (!isObj(parsed)) return null;
        const args = isObj(parsed.arguments) ? parsed.arguments : parsed;
        if (named < 0 && !Array.isArray(args.columns) && !Array.isArray(args.items)) return null;
        return { intro: text.slice(0, named < 0 ? start : named).replace(/[`(:]+\s*$/, '').trim(), args };
      } catch {
        return null;
      }
    }
  }
  return null;
}
