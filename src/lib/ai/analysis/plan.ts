/**
 * Feature 067b — the query plan the Copilot writes, and the check every plan must pass before
 * it runs (on the server against the catalog offered to the model, and again in the browser
 * against the real sources). Pure: no I/O. Allowed operations only; no SQL, no code, no
 * expressions, no regular expressions (FR-004, FR-009).
 */
import { cleanString } from '../attachments';
import { findSource, sourceLabel, type Catalog, type CatalogField, type CatalogSource, type ListKey } from './catalog';

export type SourceRef = { kind: 'sheet'; name: string; tab?: string } | { kind: 'list'; list: ListKey };
export type FilterTest = 'equals' | 'contains' | 'empty' | 'not_empty' | 'before' | 'after' | 'between' | 'gt' | 'lt';
export type CompareKeep = 'only_in_source' | 'only_in_other' | 'matched' | 'unclear';
export type Value = string | number | boolean;

export type Step =
  | { op: 'filter'; column: string; test: FilterTest; value?: Value; value2?: string | number }
  | { op: 'group_count'; column: string }
  | { op: 'count' }
  | { op: 'duplicates'; column: string }
  | { op: 'sort'; column: string; dir: 'asc' | 'desc' }
  | { op: 'limit'; n: number }
  | { op: 'compare'; with: SourceRef; on: { email?: [string, string]; name?: [string, string] }; keep: CompareKeep };

export type AnalysisPlan = { source: SourceRef; steps: Step[] };
export type CheckResult = { ok: true; plan: AnalysisPlan } | { ok: false; reason: string };

export const PLAN_LIMITS = { steps: 8, value: 120, limit: 5_000 } as const;

const TESTS: FilterTest[] = ['equals', 'contains', 'empty', 'not_empty', 'before', 'after', 'between', 'gt', 'lt'];
const KEEPS: CompareKeep[] = ['only_in_source', 'only_in_other', 'matched', 'unclear'];

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const present = (v: unknown) => v !== undefined && v !== null && v !== '';
const text = (v: unknown) => (typeof v === 'string' ? cleanString(v, PLAN_LIMITS.value).trim() : null);

/** Parses a plan date value: YYYY-MM-DD (time ignored). */
export const planDate = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v.trim()) ? v.trim().slice(0, 10) : null);

class PlanError extends Error {}
const fail = (reason: string): never => {
  throw new PlanError(reason);
};

function ref(raw: unknown, catalog: Catalog, what: string): { ref: SourceRef; source: CatalogSource } {
  if (!isObj(raw)) return fail(`The plan needs a ${what}.`);
  let r: SourceRef;
  if (raw.kind === 'list') {
    const list = text(raw.list) ?? '';
    r = { kind: 'list', list: list as ListKey };
  } else if (raw.kind === 'sheet') {
    const name = text(raw.name);
    if (!name) return fail(`The ${what} sheet has no name.`);
    const tab = text(raw.tab);
    r = { kind: 'sheet', name, ...(tab ? { tab } : {}) };
  } else return fail(`The ${what} must be a "list" or a "sheet".`);
  const source = findSource(catalog, r);
  if (!source) {
    if (r.kind === 'list') {
      const planner = ['participants', 'flights', 'hotels', 'transport', 'vendors', 'tasks'].includes(r.list);
      return fail(planner && !catalog.sources.some((s) => s.kind === 'list' && s.planner) ? `This event isn't linked to Bendie Planner, so there is no ${r.list} list.` : `There is no list called "${r.list}".`);
    }
    return fail(`No sheet called "${r.name}" was attached in this conversation.`);
  }
  // Use the catalog's exact names from here on.
  return { ref: source.kind === 'list' ? { kind: 'list', list: source.list } : { kind: 'sheet', name: source.name, tab: source.tab }, source };
}

function field(source: CatalogSource, raw: unknown): CatalogField {
  const name = text(raw);
  if (!name) return fail('A step is missing its column.');
  const hit = source.fields.find((x) => x.name === name) ?? source.fields.find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (hit) return hit;
  const lower = name.toLowerCase();
  if (source.kind === 'sheet') {
    if (source.withheld.sensitive.some((h) => h.toLowerCase() === lower)) return fail(`Column "${name}" isn't available: sensitive columns can't be used.`);
    if (source.withheld.unticked.some((h) => h.toLowerCase() === lower)) return fail(`Column "${name}" isn't shared: the organiser can tick it in "Columns shared with Copilot" and ask again.`);
  } else if (source.withheld?.some((h) => h.toLowerCase() === lower)) {
    return fail(`"${name}" isn't available: sensitive fields can't be used.`);
  }
  return fail(`${sourceLabel(source)} has no column "${name}".`);
}

function value(v: unknown): Value | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fail('A number in the plan is not valid.');
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') return cleanString(v, PLAN_LIMITS.value).trim();
  if (v === undefined || v === null) return undefined;
  return fail('Values must be text, numbers or yes/no.');
}

const isNum = (v: unknown) => (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v.replace(/,/g, ''))));

function filterStep(raw: Record<string, unknown>, source: CatalogSource): Step {
  const col = field(source, raw.column);
  const test = raw.test as FilterTest;
  if (!TESTS.includes(test)) return fail(`"${String(raw.test)}" isn't an allowed filter. Use one of: ${TESTS.join(', ')}.`);
  const v = value(raw.value);
  const v2 = value(raw.value2);
  if (test === 'empty' || test === 'not_empty') return { op: 'filter', column: col.name, test };
  if (!present(v)) return fail(`The "${test}" filter on "${col.name}" needs a value.`);
  if (test === 'before' || test === 'after' || test === 'between') {
    if (col.type !== 'date') return fail(`"${col.name}" isn't a date, so "${test}" can't be used on it.`);
    if (!planDate(v)) return fail('Dates in a plan must be written YYYY-MM-DD.');
    if (test === 'between') {
      if (!planDate(v2)) return fail('"between" needs a second date (value2), written YYYY-MM-DD.');
      return { op: 'filter', column: col.name, test, value: planDate(v)!, value2: planDate(v2)! };
    }
    return { op: 'filter', column: col.name, test, value: planDate(v)! };
  }
  if (test === 'gt' || test === 'lt') {
    if (col.type !== 'number') return fail(`"${col.name}" isn't a number, so "${test}" can't be used on it.`);
    if (!isNum(v)) return fail(`"${test}" needs a number.`);
    return { op: 'filter', column: col.name, test, value: Number(String(v).replace(/,/g, '')) };
  }
  if (test === 'equals' && col.type === 'date' && !planDate(v)) return fail('Dates in a plan must be written YYYY-MM-DD.');
  return { op: 'filter', column: col.name, test, value: test === 'equals' && col.type === 'date' ? planDate(v)! : v! };
}

function pair(raw: unknown, a: CatalogSource, b: CatalogSource, kind: 'email' | 'name'): [string, string] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw) || raw.length !== 2) return fail(`compare "on.${kind}" must name one column in each source.`);
  const x = field(a, raw[0]);
  const y = field(b, raw[1]);
  if (kind === 'email' && (x.type !== 'email' || y.type !== 'email') && !(/mail/i.test(x.name) && /mail/i.test(y.name)))
    return fail('compare by email needs an email column in each source.');
  return [x.name, y.name];
}

function compareStep(raw: Record<string, unknown>, catalog: Catalog, source: CatalogSource): Step {
  const other = ref(raw.with, catalog, 'source to compare with');
  const on = isObj(raw.on) ? raw.on : {};
  const email = pair(on.email, source, other.source, 'email');
  const name = pair(on.name, source, other.source, 'name');
  if (!email && !name) return fail('compare needs columns to match on: "email", "name" or both.');
  const keep = raw.keep as CompareKeep;
  if (!KEEPS.includes(keep)) return fail(`compare "keep" must be one of: ${KEEPS.join(', ')}.`);
  return { op: 'compare', with: other.ref, on: { ...(email ? { email } : {}), ...(name ? { name } : {}) }, keep };
}

/** Checks a plan from the model (or a request) against the catalog. Unknown keys are dropped. */
export function checkPlan(raw: unknown, catalog: Catalog): CheckResult {
  try {
    if (!isObj(raw)) return fail('The plan must be an object with "source" and "steps".');
    const { ref: source, source: src } = ref(raw.source, catalog, 'source');
    if (!Array.isArray(raw.steps) || raw.steps.length === 0) return fail('The plan needs at least one step.');
    if (raw.steps.length > PLAN_LIMITS.steps) return fail(`A plan can have at most ${PLAN_LIMITS.steps} steps.`);
    const steps: Step[] = [];
    let ended: string | null = null;
    // After a compare that keeps the other source's rows, sort and limit apply to that source.
    let current = src;
    for (const s of raw.steps) {
      if (!isObj(s)) return fail('Each step must be an object.');
      const op = s.op;
      if (ended && op !== 'sort' && op !== 'limit') return fail(`Only "sort" or "limit" can come after "${ended}".`);
      switch (op) {
        case 'filter':
          steps.push(filterStep(s, current));
          break;
        case 'group_count':
          steps.push({ op, column: field(current, s.column).name });
          ended = op;
          break;
        case 'duplicates':
          steps.push({ op, column: field(current, s.column).name });
          ended = op;
          break;
        case 'count':
          steps.push({ op });
          ended = op;
          break;
        case 'sort': {
          const dir = s.dir === 'desc' ? 'desc' : 'asc';
          // After grouping, sort by "count" or by the group column.
          const col = ended === 'group_count' && s.column === 'count' ? 'count' : field(current, s.column).name;
          steps.push({ op, column: col, dir });
          break;
        }
        case 'limit': {
          const n = Number(s.n);
          if (!Number.isInteger(n) || n < 1 || n > PLAN_LIMITS.limit) return fail(`"limit" must be a whole number from 1 to ${PLAN_LIMITS.limit.toLocaleString('en-GB')}.`);
          steps.push({ op, n });
          break;
        }
        case 'compare': {
          if (steps.some((x) => x.op === 'compare')) return fail('A plan can have only one compare.');
          const c = compareStep(s, catalog, current) as Extract<Step, { op: 'compare' }>;
          steps.push(c);
          ended = op;
          if (c.keep === 'only_in_other') current = findSource(catalog, c.with)!;
          break;
        }
        default:
          return fail(`"${String(op)}" isn't an allowed step. Use: filter, group_count, count, duplicates, sort, limit, compare.`);
      }
    }
    return { ok: true, plan: { source, steps } };
  } catch (err) {
    if (err instanceof PlanError) return { ok: false, reason: err.message };
    throw err;
  }
}

/** The plan as one compact line for the conversation history, so follow-ups can refine it. Holds no rows. */
export function planToHistoryLine(plan: AnalysisPlan): string {
  return `[analysis plan: ${JSON.stringify(plan)}]`;
}

/** The usage-record tool name: "plan_analysis:<source>:<ops>", at most 40 characters. */
export function usageName(plan: AnalysisPlan): string {
  const src = plan.source.kind === 'list' ? plan.source.list : 'sheet';
  const ops = [...new Set(plan.steps.map((s) => s.op))].join(',');
  return `plan_analysis:${src}:${ops}`.slice(0, 40);
}

/** The model's intro may not state a figure: any number not in the question swaps it for a neutral one. */
export function safeIntro(intro: string, question: string): string {
  const fallback = 'Here’s the answer, counted in your browser.';
  if (!intro.trim()) return fallback;
  const asked = new Set(question.match(/\d+/g) ?? []);
  return (intro.match(/\d+/g) ?? []).every((n) => asked.has(n)) ? intro.trim() : fallback;
}

const PLAN_MARK = '[analysis plan:';

/**
 * A plan the model wrote out as text (copying the "[analysis plan: …]" lines of earlier answers)
 * instead of calling plan_analysis. Returns the words before it as the intro, or null.
 */
export function writtenPlan(text: string): { intro: string; plan: unknown } | null {
  const at = text.indexOf(PLAN_MARK);
  if (at < 0) return null;
  const start = text.indexOf('{', at);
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
        return { intro: text.slice(0, at).trim(), plan: JSON.parse(text.slice(start, i + 1)) };
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** The reply without any written-out plan line (never shown to the organiser). */
export const withoutWrittenPlan = (text: string) => {
  const at = text.indexOf(PLAN_MARK);
  return at < 0 ? text : text.slice(0, at).trim();
};
