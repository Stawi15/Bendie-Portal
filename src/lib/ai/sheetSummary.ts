/**
 * Feature 067a — sheet summaries for the Copilot (FR-011–FR-015). Pure; runs in the browser.
 *
 * Reduces a parsed sheet to headings, types, empty counts and up to 3 masked samples per
 * ticked, non-sensitive column. Never returns rows. Cells aimed at the AI and formula
 * cells become findings and are never used as samples.
 */
import { ATTACHMENT_CAPS, type ColumnSummary, type ColumnType, type Finding, type SheetAttachment } from './attachments';
import { isInjection, looksLikeFormula } from './attachmentGuard';
import { classifyHeading } from './sensitiveColumns';

export type ColumnDecision = 'shared' | 'unticked' | 'sensitive';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s().-]{7,20}$/;
const NUMBER = /^[+-]?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?%?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?$/;
const DMY_DATE = /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/;
const NAMED_DATE = /^\d{1,2} (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{2,4}$/i;
const YESNO = /^(yes|no|y|n|true|false|ndiyo|hapana)$/i;

function typeOf(v: string): ColumnType {
  if (EMAIL.test(v)) return 'email';
  if (YESNO.test(v)) return 'yesno';
  if (ISO_DATE.test(v) || DMY_DATE.test(v) || NAMED_DATE.test(v)) return 'date';
  if (NUMBER.test(v)) return 'number';
  if (PHONE.test(v) && v.replace(/\D/g, '').length >= 7) return 'phone';
  return 'text';
}

/** The type most (≥ 80%) filled cells share; otherwise text. */
export function detectType(values: string[]): ColumnType {
  const filled = values.map((v) => v.trim()).filter(Boolean);
  if (!filled.length) return 'text';
  const counts = new Map<ColumnType, number>();
  for (const v of filled) counts.set(typeOf(v), (counts.get(typeOf(v)) ?? 0) + 1);
  const [best, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return n / filled.length >= 0.8 ? best : 'text';
}

/** Headings whose values are people: every word is cut to its first letter. */
const NAME_HEADING = /\b(name|names|first|last|surname|full ?name|guest|guests|attendee|participant|delegate|person|contact|speaker|organi[sz]er|host|jina|mgeni|wageni)\b/i;
/** Columns named by letter (no heading row, T029): we can't tell what they hold, so mask as names. */
const LETTERED_HEADING = /^Column [A-Z]{1,3}$/;
/** Looks like an ID, account or document number: 5+ digits in a row, or letters followed by 5+ digits. */
const ID_LIKE = /\d{5,}|\b[A-Z]{1,3}[-\s]?\d{5,}\b/i;
/** Looks like a person's name: 2–4 capitalised words of letters ("Amina Otieno", "Mary-Jane O’Neil"). */
const PERSON_LIKE = /^[A-ZÀ-Ý][a-zà-ÿ'’-]+( [A-ZÀ-Ý][a-zà-ÿ'’.-]+){1,3}$/;

/** Digits kept only at the end: "A1234567" → "A•••••67". */
const maskDigits = (v: string) => {
  let seen = 0;
  const total = (v.match(/\d/g) ?? []).length;
  return v.replace(/\d/g, (d) => (++seen > total - 2 ? d : '•'));
};
const maskEmail = (v: string) => {
  const at = v.lastIndexOf('@');
  return at > 0 ? `${v[0]}•••@${v.slice(at + 1)}` : '•••';
};
const maskPhone = (v: string) => `•••${v.replace(/\D/g, '').slice(-2)}`;
const initials = (v: string) => v.split(' ').map((w) => `${w[0]}•••`).join(' ');

/**
 * A masked example (FR-014). Each value is masked by what it looks like, not only by its
 * column's type, so a stray email, phone number or name in a text column is never shared whole:
 * emails a•••@domain, phones and ID-like values keep their last 2 digits, names keep each
 * word's first letter (always for person headings and lettered columns), other text at most
 * 12 characters.
 */
export function maskSample(type: ColumnType, value: string, heading = ''): string {
  const v = value.trim().replace(/\s+/g, ' ');
  const cap = (s: string) => s.slice(0, ATTACHMENT_CAPS.sampleChars);
  if (!v) return '';
  if (type === 'email' || EMAIL.test(v)) return cap(maskEmail(v));
  if (type === 'phone' || (type === 'text' && PHONE.test(v) && v.replace(/\D/g, '').length >= 7)) return maskPhone(v);
  if ((type === 'text' || type === 'number') && ID_LIKE.test(v)) return cap(maskDigits(v.length > 12 ? `${v.slice(0, 12)}…` : v));
  if (type === 'number' || type === 'date' || type === 'yesno') return cap(v);
  if (NAME_HEADING.test(heading) || LETTERED_HEADING.test(heading) || PERSON_LIKE.test(v)) return cap(initials(v.length > 40 ? v.slice(0, 40) : v));
  return v.length > 12 ? `${v.slice(0, 12)}…` : v;
}

/** Spreadsheet column letters for a 0-based index (0 → A, 26 → AA). */
export function columnLetter(index: number): string {
  let s = '';
  let n = index + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** True when the "headings" look like a data row (no heading row in the file). */
export function headingsLookLikeData(headers: string[]): boolean {
  if (!headers.length) return false;
  const dataLike = headers.filter((h) => {
    const t = typeOf(h.trim());
    return t === 'email' || t === 'phone' || t === 'number' || t === 'date' || h.trim().length > 40;
  }).length;
  return dataLike >= Math.max(1, Math.ceil(headers.length / 3));
}

/**
 * When the first row is data, not headings (T029), name the columns "Column A", "Column B"… and
 * keep that row as data, so no cell value is ever sent as a heading.
 */
export function withColumnLetters<T extends { headers: string[]; rows: Record<string, string>[]; rowNumbers?: number[]; headerRow?: number }>(
  sheet: T
): T & { lettered: boolean } {
  if (!headingsLookLikeData(sheet.headers)) return { ...sheet, lettered: false };
  const names = sheet.headers.map((_, i) => `Column ${columnLetter(i)}`);
  const relabel = (row: Record<string, string>) => Object.fromEntries(sheet.headers.map((h, i) => [names[i], row[h] ?? '']));
  const first = Object.fromEntries(sheet.headers.map((h, i) => [names[i], h]));
  const firstRow = sheet.headerRow ?? 1;
  return {
    ...sheet,
    headers: names,
    rows: [first, ...sheet.rows.map(relabel)],
    rowNumbers: [firstRow, ...(sheet.rowNumbers ?? sheet.rows.map((_, r) => r + 2))],
    lettered: true,
  };
}

/** Default decisions: sensitive headings locked out, everything else shared. */
export function defaultDecisions(headers: string[]): Record<string, ColumnDecision> {
  return Object.fromEntries(headers.map((h) => [h, classifyHeading(h) === 'sensitive' ? 'sensitive' : 'shared']));
}

export type SummaryInput = {
  name: string;
  tab: string;
  headers: string[];
  rows: Record<string, string>[];
  /** Excel row number of each entry in rows (CSV: heading row is 1, so data starts at 2). */
  rowNumbers?: number[];
  /** Cells that held a formula in the file ("B7"). */
  formulaCells?: string[];
  decisions: Record<string, ColumnDecision>;
};

/** The summary the Copilot receives. Rows never leave this function. */
export function summarise(input: SummaryInput): SheetAttachment {
  const findings: Finding[] = [];
  const flagged = new Set<string>();
  const ref = (col: number, row: number) => `${columnLetter(col)}${input.rowNumbers?.[row] ?? row + 2}`;
  const headers = input.headers.slice(0, ATTACHMENT_CAPS.sheetColumns);

  for (const cell of input.formulaCells ?? []) {
    flagged.add(cell);
    if (findings.length < ATTACHMENT_CAPS.findings) findings.push({ kind: 'formula', where: `${input.tab}!${cell}`.slice(0, 40) });
  }
  headers.forEach((h, c) => {
    if (isInjection(h) && findings.length < ATTACHMENT_CAPS.findings) findings.push({ kind: 'instruction', where: `${input.tab}!${columnLetter(c)}1 (heading)`.slice(0, 40) });
    input.rows.forEach((row, r) => {
      const v = row[h] ?? '';
      if (!v) return;
      const at = ref(c, r);
      const kind = isInjection(v) ? 'instruction' : looksLikeFormula(v) ? 'formula' : null;
      if (kind && !flagged.has(at)) {
        flagged.add(at);
        if (findings.length < ATTACHMENT_CAPS.findings) findings.push({ kind, where: `${input.tab}!${at}`.slice(0, 40) });
      }
    });
  });

  const columns: ColumnSummary[] = [];
  const sensitive: string[] = [];
  const unticked: string[] = [];
  headers.forEach((h, c) => {
    // Sensitive is decided here again, so a tampered decision can't share it.
    const decision = classifyHeading(h) === 'sensitive' ? 'sensitive' : (input.decisions[h] ?? 'shared');
    const heading = h.slice(0, ATTACHMENT_CAPS.heading);
    if (decision === 'sensitive') return void sensitive.push(heading);
    if (decision === 'unticked') return void unticked.push(heading);
    // A heading aimed at the AI is withheld as well (shown to the organiser as a finding).
    if (isInjection(h)) return void unticked.push('(heading removed)');
    const values = input.rows.map((row) => row[h] ?? '');
    const type = detectType(values);
    const samples: string[] = [];
    // Each column starts its examples at a different row, so the examples of different columns
    // don't line up into one person's record (FR-014).
    const start = values.length ? (c * 7 + Math.floor(values.length / 3)) % values.length : 0;
    for (let k = 0; k < values.length && samples.length < ATTACHMENT_CAPS.samples; k += 1) {
      const r = (start + k) % values.length;
      const v = values[r].trim();
      if (!v || flagged.has(ref(c, r))) continue;
      const masked = maskSample(type, v, h);
      if (masked && !samples.includes(masked)) samples.push(masked);
    }
    columns.push({ heading, type, empty: values.filter((v) => !v.trim()).length, samples });
  });

  return {
    type: 'sheet',
    name: input.name.slice(0, ATTACHMENT_CAPS.name),
    tab: input.tab.slice(0, ATTACHMENT_CAPS.heading),
    rows: Math.min(input.rows.length, ATTACHMENT_CAPS.sheetRows),
    columns,
    withheld: { sensitive, unticked },
    findings,
  };
}
