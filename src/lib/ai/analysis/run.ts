/**
 * Feature 067b — runs a checked plan on rows held in the browser (FR-003, FR-004). Pure: the
 * rows are passed in, nothing is fetched or sent. Also writes the figures sentence and the
 * plain-words description shown with every answer, so the figures never come from the model.
 */
import type { Catalog, CatalogField, CatalogSource } from './catalog';
import { findSource, sourceLabel } from './catalog';
import { compareRows, normEmail, type AnalysisRow, type Cell } from './match';
import type { AnalysisPlan, FilterTest, SourceRef, Step } from './plan';

export type { AnalysisRow, Cell } from './match';
export type SourceRows = { source: CatalogSource; rows: AnalysisRow[] };

export type AnalysisResult =
  | { kind: 'rows'; total: number; of: number; columns: CatalogField[]; rows: AnalysisRow[]; source: CatalogSource; unreadableDates: number }
  | { kind: 'groups'; total: number; column: CatalogField; groups: { label: string; count: number }[]; source: CatalogSource; unreadableDates: number }
  /** A count after a filter keeps the rows it counted, so "which…?" answers can show them. */
  | { kind: 'count'; total: number; of: number; source: CatalogSource; unreadableDates: number; columns?: CatalogField[]; rows?: AnalysisRow[] }
  | { kind: 'duplicates'; total: number; column: CatalogField; groups: { label: string; count: number }[]; columns: CatalogField[]; rows: AnalysisRow[]; source: CatalogSource; unreadableDates: number }
  | {
      kind: 'compare';
      keep: 'only_in_source' | 'only_in_other' | 'matched' | 'unclear';
      total: number;
      counts: { onlyInSource: number; onlyInOther: number; matched: number; byEmail: number; byName: number; unclear: number };
      columns: CatalogField[];
      rows: AnalysisRow[];
      source: CatalogSource;
      other: CatalogSource;
      unreadableDates: number;
    };

// ─── Values ────────────────────────────────────────────────────────────────

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');
const validYmd = (y: number, m: number, d: number) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2200 ? `${y}-${pad(m)}-${pad(d)}` : null);

/**
 * A cell as a calendar date (YYYY-MM-DD), or null when it can't be read. Same formats as 067a's
 * type detection: ISO (with or without a time), day-first D/M/Y (British), "11 Mar 2027".
 */
export function parseDate(v: Cell): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return validYmd(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s);
  if (m) return validYmd(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  m = /^(\d{1,2}) ([a-z]+)\.? (\d{2,4})$/i.exec(s);
  if (m) {
    const month = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
    return month ? validYmd(m[3].length === 2 ? 2000 + +m[3] : +m[3], month, +m[1]) : null;
  }
  return null;
}

export function parseNumber(v: Cell): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const n = Number(v.trim().replace(/,/g, '').replace(/%$/, ''));
  return v.trim() && Number.isFinite(n) ? n : null;
}

const YES = /^(yes|y|true|ndiyo|1)$/i;
const NO = /^(no|n|false|hapana|0)$/i;
function yesNo(v: Cell | undefined): boolean | null {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') return YES.test(v.trim()) ? true : NO.test(v.trim()) ? false : null;
  return null;
}

const isEmpty = (v: Cell | undefined) => v === null || v === undefined || (typeof v === 'string' && !v.trim());
export const cellText = (v: Cell | undefined): string => (v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v));
const textKey = (v: Cell | undefined) => cellText(v).trim().replace(/\s+/g, ' ').toLowerCase();

// ─── Steps ─────────────────────────────────────────────────────────────────

function fieldOf(source: CatalogSource, name: string): CatalogField {
  return source.fields.find((f) => f.name === name) ?? { name, type: 'text', label: name };
}

function applyFilter(rows: AnalysisRow[], step: Extract<Step, { op: 'filter' }>, field: CatalogField, bad: Set<string>): AnalysisRow[] {
  const t: FilterTest = step.test;
  if (t === 'empty') return rows.filter((r) => isEmpty(r.cells[field.name]));
  if (t === 'not_empty') return rows.filter((r) => !isEmpty(r.cells[field.name]));
  if (field.type === 'date' && (t === 'equals' || t === 'before' || t === 'after' || t === 'between')) {
    const a = String(step.value);
    const b = step.value2 !== undefined ? String(step.value2) : a;
    return rows.filter((r) => {
      const v = r.cells[field.name];
      if (isEmpty(v)) return false;
      const d = parseDate(v ?? null);
      if (!d) {
        bad.add(r.id); // counted separately as "date not readable", never silently dropped
        return false;
      }
      return t === 'equals' ? d === a : t === 'before' ? d < a : t === 'after' ? d > a : d >= (a < b ? a : b) && d <= (a < b ? b : a);
    });
  }
  if (t === 'gt' || t === 'lt') {
    const n = Number(step.value);
    return rows.filter((r) => {
      const v = parseNumber(r.cells[field.name] ?? null);
      return v !== null && (t === 'gt' ? v > n : v < n);
    });
  }
  if (t === 'contains') {
    const needle = textKey(step.value ?? '');
    return rows.filter((r) => textKey(r.cells[field.name]).includes(needle));
  }
  // equals
  if (field.type === 'yesno' || typeof step.value === 'boolean') {
    const want = yesNo(step.value ?? null);
    if (want !== null) return rows.filter((r) => yesNo(r.cells[field.name]) === want);
  }
  if (field.type === 'number') {
    const n = parseNumber(step.value ?? null);
    if (n !== null) return rows.filter((r) => parseNumber(r.cells[field.name] ?? null) === n);
  }
  if (field.type === 'email') {
    const want = normEmail(String(step.value ?? ''));
    return rows.filter((r) => normEmail(r.cells[field.name] ?? null) === want);
  }
  const want = textKey(step.value ?? '');
  return rows.filter((r) => textKey(r.cells[field.name]) === want);
}

function sortKey(v: Cell | undefined, type: CatalogField['type']): string | number {
  if (type === 'number') return parseNumber(v ?? null) ?? Number.POSITIVE_INFINITY;
  if (type === 'date') return parseDate(v ?? null) ?? '9999';
  return textKey(v);
}

function sortRows(rows: AnalysisRow[], field: CatalogField, dir: 'asc' | 'desc'): AnalysisRow[] {
  const k = (r: AnalysisRow) => sortKey(r.cells[field.name], field.type);
  const out = [...rows].sort((a, b) => {
    const x = k(a);
    const y = k(b);
    return x < y ? -1 : x > y ? 1 : 0;
  });
  return dir === 'desc' ? out.reverse() : out;
}

function groupsOf(rows: AnalysisRow[], field: CatalogField) {
  const map = new Map<string, { label: string; count: number }>();
  for (const r of rows) {
    const v = r.cells[field.name];
    const label = isEmpty(v) ? '(empty)' : field.type === 'date' ? (parseDate(v ?? null) ?? cellText(v)) : cellText(v).trim().replace(/\s+/g, ' ');
    const key = field.type === 'email' ? normEmail(v ?? null) || '(empty)' : label.toLowerCase();
    const g = map.get(key);
    if (g) g.count += 1;
    else map.set(key, { label, count: 1 });
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** Which columns a rows table shows: the plan's columns first, then the source's own order. */
export function displayColumns(source: CatalogSource, plan: AnalysisPlan): CatalogField[] {
  const used = plan.steps.flatMap((s) => ('column' in s ? [s.column] : s.op === 'compare' ? [s.on.email?.[0], s.on.name?.[0]].filter((x): x is string => !!x) : []));
  const first = source.fields.filter((f) => f.name === source.fields[0]?.name);
  const rest = source.fields.filter((f) => used.includes(f.name) && !first.includes(f));
  return [...first, ...rest, ...source.fields.filter((f) => !first.includes(f) && !rest.includes(f))];
}

/** Runs a checked plan. `rowsFor` returns the loaded rows of a source (attached sheet or list). */
export function runPlan(plan: AnalysisPlan, catalog: Catalog, rowsFor: (ref: SourceRef) => AnalysisRow[]): AnalysisResult {
  const source = findSource(catalog, plan.source);
  if (!source) throw new Error('source_missing');
  const all = rowsFor(plan.source);
  let rows = all;
  const bad = new Set<string>();
  let result = null as AnalysisResult | null;

  for (const step of plan.steps) {
    if (step.op === 'filter') rows = applyFilter(rows, step, fieldOf(source, step.column), bad);
    else if (step.op === 'sort') {
      if (result?.kind === 'groups' || result?.kind === 'duplicates') {
        const groups = [...result.groups].sort((a, b) => (step.column === 'count' ? a.count - b.count : a.label.localeCompare(b.label)));
        result = { ...result, groups: step.dir === 'desc' ? groups.reverse() : groups };
      } else if (result?.kind === 'compare') {
        result = { ...result, rows: sortRows(result.rows, fieldOf(result.keep === 'only_in_other' ? result.other : source, step.column), step.dir) };
      } else rows = sortRows(rows, fieldOf(source, step.column), step.dir);
    } else if (step.op === 'limit') {
      if (result?.kind === 'groups' || result?.kind === 'duplicates') result = { ...result, groups: result.groups.slice(0, step.n) };
      else if (result?.kind === 'compare') result = { ...result, rows: result.rows.slice(0, step.n) };
      else rows = rows.slice(0, step.n);
    } else if (step.op === 'count') {
      const filtered = plan.steps.slice(0, plan.steps.indexOf(step)).some((s) => s.op === 'filter');
      result = { kind: 'count', total: rows.length, of: all.length, source, unreadableDates: bad.size, ...(filtered ? { columns: displayColumns(source, plan), rows } : {}) };
    } else if (step.op === 'group_count') {
      const column = fieldOf(source, step.column);
      result = { kind: 'groups', total: rows.length, column, groups: groupsOf(rows, column), source, unreadableDates: bad.size };
    } else if (step.op === 'duplicates') {
      const column = fieldOf(source, step.column);
      const groups = groupsOf(rows, column).filter((g) => g.count > 1 && g.label !== '(empty)');
      const keys = new Set(groups.map((g) => (column.type === 'email' ? normEmail(g.label) : g.label.toLowerCase())));
      const key = (r: AnalysisRow) => (column.type === 'email' ? normEmail(r.cells[column.name] ?? null) : cellText(r.cells[column.name]).trim().replace(/\s+/g, ' ').toLowerCase());
      const dupRows = sortRows(
        rows.filter((r) => keys.has(key(r))),
        column,
        'asc'
      );
      result = { kind: 'duplicates', total: dupRows.length, column, groups, columns: displayColumns(source, plan), rows: dupRows, source, unreadableDates: bad.size };
    } else if (step.op === 'compare') {
      const other = findSource(catalog, step.with);
      if (!other) throw new Error('source_missing');
      const o = compareRows(rows, rowsFor(step.with), step.on);
      const pick = step.keep === 'only_in_source' ? o.onlyInSource : step.keep === 'only_in_other' ? o.onlyInOther : step.keep === 'matched' ? o.matched : o.unclear;
      result = {
        kind: 'compare',
        keep: step.keep,
        total: pick.length,
        counts: { onlyInSource: o.onlyInSource.length, onlyInOther: o.onlyInOther.length, matched: o.matched.length, byEmail: o.byEmail, byName: o.byName, unclear: o.unclear.length },
        columns: step.keep === 'only_in_other' ? other.fields : displayColumns(source, plan),
        rows: pick,
        source,
        other,
        unreadableDates: bad.size,
      };
    }
  }
  return result ?? { kind: 'rows', total: rows.length, of: all.length, columns: displayColumns(source, plan), rows, source, unreadableDates: bad.size };
}

// ─── Words ─────────────────────────────────────────────────────────────────

const nounOf = (s: CatalogSource, n: number) => (s.kind === 'list' ? s.noun[n === 1 ? 0 : 1] : n === 1 ? 'row' : 'rows');
const num = (n: number) => n.toLocaleString('en-GB');

/** The figures, written by the browser from the result (never by the model). */
export function figuresSentence(r: AnalysisResult): string {
  const tail = r.unreadableDates ? ` ${num(r.unreadableDates)} ${r.unreadableDates === 1 ? 'row has a date that couldn’t be read and wasn’t' : 'rows have a date that couldn’t be read and weren’t'} counted.` : '';
  switch (r.kind) {
    case 'rows':
    case 'count':
      if (r.total === 0) return `None.${tail}`;
      return `${num(r.total)} of ${num(r.of)} ${nounOf(r.source, r.of)}.${tail}`;
    case 'groups':
      if (r.total === 0) return `None.${tail}`;
      return `${num(r.groups.length)} ${r.groups.length === 1 ? 'group' : 'groups'}, ${num(r.total)} ${nounOf(r.source, r.total)} in total.${tail}`;
    case 'duplicates':
      if (!r.groups.length) return `No duplicates.${tail}`;
      return `${num(r.groups.length)} ${r.groups.length === 1 ? 'value appears' : 'values appear'} more than once, on ${num(r.total)} ${nounOf(r.source, r.total)}.${tail}`;
    case 'compare': {
      const c = r.counts;
      const a = sourceLabel(r.source);
      const b = sourceLabel(r.other);
      const matched = `${num(c.matched)} matched (${num(c.byEmail)} by email, ${num(c.byName)} by name)`;
      const unclear = c.unclear ? `, ${num(c.unclear)} unclear` : '';
      return `${num(c.onlyInSource)} in ${a} only, ${num(c.onlyInOther)} in ${b} only, ${matched}${unclear}.${tail}`;
    }
  }
}

const TEST_WORDS: Record<FilterTest, string> = {
  equals: 'is',
  contains: 'contains',
  empty: 'is empty',
  not_empty: 'is not empty',
  before: 'is before',
  after: 'is after',
  between: 'is between',
  gt: 'is more than',
  lt: 'is less than',
};

const KEEP_WORDS = { only_in_source: 'kept the rows not found in', only_in_other: 'kept the rows found only in', matched: 'kept the rows matched in', unclear: 'kept the rows with an unclear match in' } as const;

/** The plan in plain words, for "How this was counted". */
export function describePlan(plan: AnalysisPlan, catalog: Catalog): string {
  const source = findSource(catalog, plan.source);
  if (!source) return '';
  const label = (s: CatalogSource, name: string) => (name === 'count' ? 'count' : (s.fields.find((f) => f.name === name)?.label ?? name));
  let current = source;
  const parts: string[] = [`From ${sourceLabel(source)}`];
  for (const s of plan.steps) {
    if (s.op === 'filter') {
      const v = s.value === undefined ? '' : ` ${cellText(s.value)}`;
      parts.push(`where ${label(current, s.column)} ${TEST_WORDS[s.test]}${s.test === 'between' ? ` ${cellText(s.value ?? '')} and ${cellText(s.value2 ?? '')}` : v}`);
    } else if (s.op === 'group_count') parts.push(`counted by ${label(current, s.column)}`);
    else if (s.op === 'count') parts.push('counted');
    else if (s.op === 'duplicates') parts.push(`found ${label(current, s.column)} values that appear more than once`);
    else if (s.op === 'sort') parts.push(`sorted by ${label(current, s.column)}${s.dir === 'desc' ? ', highest first' : ''}`);
    else if (s.op === 'limit') parts.push(`first ${num(s.n)}`);
    else if (s.op === 'compare') {
      const other = findSource(catalog, s.with);
      const how = [s.on.email ? 'email' : '', s.on.name ? (s.on.email ? 'then name' : 'name') : ''].filter(Boolean).join(', ');
      parts.push(`compared with ${other ? sourceLabel(other) : 'the other source'} by ${how}, and ${KEEP_WORDS[s.keep]} ${s.keep === 'only_in_other' ? (other ? sourceLabel(other) : 'it') : other ? sourceLabel(other) : 'it'}`);
      if (s.keep === 'only_in_other' && other) current = other;
    }
  }
  return `${parts.join(', ')}.`;
}
