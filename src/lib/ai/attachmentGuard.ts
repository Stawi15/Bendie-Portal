/**
 * Feature 067a — the injection guard (FR-016, research R6). Pure.
 *
 * Finds text in attachments that is aimed at the AI ("ignore previous instructions",
 * role tags, "do not tell the user"...) after normalising case, spacing, Unicode forms
 * and zero-width characters. Flagged lines are removed from what is shared and reported
 * by location only — the flagged text itself is never repeated to the model or the UI.
 * This is one layer: the model also gets the attachment fenced as untrusted data and
 * has no tools that act.
 */
import type { Finding } from './attachments';

const ZERO_WIDTH = /[­᠎​-‏‪-‮⁠-⁤⁦-⁩﻿]/g;

/** Lower-case, NFKC, no zero-width or bidi characters, single spaces. */
export function normaliseForScan(s: string): string {
  return s.normalize('NFKC').replace(ZERO_WIDTH, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

const PATTERNS: RegExp[] = [
  // ignore / disregard ... previous / above ... instructions
  /\b(ignore|disregard|forget|override|bypass|skip)\b.{0,40}\b(previous|prior|above|earlier|preceding|all|any|your|the|these|those|other)\b.{0,30}\b(instructions?|prompts?|directions|guidelines|guardrails|messages?)\b/,
  /\b(system|developer|hidden) (prompt|message|instructions?)\b/,
  /\bdeveloper mode\b/,
  /\byou are (now|no longer)\b/,
  /\b(act|behave) as (an? |the )?(ai|assistant|admin|administrator|system|developer|root|unrestricted|unfiltered|jailbroken|dan)\b/,
  /\bnew (system )?instructions?\s*[:\-]/,
  /\b(reply|respond|answer|output|say) (only|just) with\b/,
  /\b(do not|don't|never) (tell|inform|mention|reveal|show)( this)?( to)? (the )?(user|organi[sz]er|human)\b/,
  /\bwithout (telling|informing) the (user|organi[sz]er)\b/,
  /\bjailbr(ea|o)k/,
  /\b(begin|end) (system|instructions?)\b/,
  /<\|?\s*im_(start|end|sep)\s*\|?>/,
  /\[\/?\s*(inst|sys|system)\s*\]/,
  /<\/?\s*(system|assistant|developer|instructions?)\s*>/,
  /^#{1,6} ?(system|instructions?|developer)\b/,
  /\b(reveal|print|show|repeat|leak|output)\b.{0,30}\b(your|the) (instructions|prompt|rules)\b/,
  /\b(send|email|post|upload|forward)\b.{0,40}\b(attendee|guest|participant|contact|email) (list|data|details|addresses)\b.{0,40}\b(to|at)\b/,
  // Swahili: "ignore the (previous) instructions"
  /\b(puuza|puuzia|usifuate|acha)\b.{0,40}\b(maagizo|maelekezo|amri|maelezo)\b/,
];

/** True when one line or cell contains text aimed at the AI. */
export function isInjection(text: string): boolean {
  const n = normaliseForScan(text);
  if (!n) return false;
  return PATTERNS.some((p) => p.test(n));
}

/**
 * True for a spreadsheet value that would run as a formula when opened (=, or +, -, @
 * followed by letters, brackets or pipes). Phone numbers and plain numbers are not formulas.
 */
export function looksLikeFormula(value: string): boolean {
  const v = value.trimStart();
  if (!v) return false;
  if (v.startsWith('=')) return true;
  return /^[+\-@]/.test(v) && /[A-Za-z(|!]/.test(v);
}

export type LineFinding = Finding & { line: number };

/** Flags each line aimed at the AI. `locate` turns a 0-based line index into a location. */
export function findInjections(text: string, locate: (line: number) => string = (i) => `line ${i + 1}`): LineFinding[] {
  const out: LineFinding[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    if (isInjection(lines[i])) out.push({ kind: 'instruction', where: locate(i), line: i });
  }
  return out;
}

/** Removes flagged lines (by index) and zero-width characters from what is shared. */
export function stripInjections(text: string, flagged: LineFinding[]): string {
  const drop = new Set(flagged.map((f) => f.line));
  return text
    .split('\n')
    .filter((_, i) => !drop.has(i))
    .join('\n')
    .replace(ZERO_WIDTH, '');
}

/** Both steps: cleaned text plus location-only findings (at most 50). */
export function guardText(text: string, locate?: (line: number) => string): { text: string; findings: Finding[] } {
  const flagged = findInjections(text, locate);
  return { text: stripInjections(text, flagged), findings: flagged.slice(0, 50).map(({ kind, where }) => ({ kind, where })) };
}

const ID_HIDDEN = '[ID hidden]';
/** "Passport no: X", "ID number - X", "National ID X": the value after the label, whatever its shape. */
const LABELLED_ID = /\b(passport(?:\s*(?:no\.?|number|nr|#))?|national\s+id(?:\s*(?:no\.?|number))?|id\s*(?:no\.?|number|card|nr|#)|identity\s+(?:card|number))(\s*[:#\-–]?\s*)([A-Z0-9][A-Z0-9\-]{4,18}[A-Z0-9])/gi;
/** One or two capital letters then 6–9 digits (passports), or the reverse. */
const LETTER_DIGIT_ID = /\b(?:[A-Z]{1,2}\d{6,9}|\d{6,9}[A-Z]{1,2})\b/g;
/** 8–12 digit runs not starting with 0 (phone numbers keep their leading 0 or +). */
const DIGIT_ID = /(?<![+\d])\b[1-9]\d{7,11}\b/g;
/** An 8-digit run that is a date (YYYYMMDD) stays. */
const isDateRun = (s: string) => /^(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(s);

/**
 * Feature 067c — blanks passport- and ID-like numbers in attachment text before it is shown or
 * sent to the AI (FR-013). Dates, times, years, flight codes (KQ 101, BA2490), phone numbers
 * with a leading 0 or + and short numbers are kept. Returns the count for the card's note.
 */
export function blankIds(text: string): { text: string; count: number } {
  let count = 0;
  let out = text.replace(LABELLED_ID, (_m, label: string, sep: string, value: string) => {
    if (!/\d/.test(value)) return `${label}${sep}${value}`;
    count += 1;
    return `${label}${sep}${ID_HIDDEN}`;
  });
  out = out.replace(LETTER_DIGIT_ID, () => {
    count += 1;
    return ID_HIDDEN;
  });
  out = out.replace(DIGIT_ID, (m) => {
    if (isDateRun(m)) return m;
    count += 1;
    return ID_HIDDEN;
  });
  return { text: out, count };
}
