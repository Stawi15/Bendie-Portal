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
