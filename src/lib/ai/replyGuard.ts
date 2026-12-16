/**
 * Feature 070 — the reply check (FR-003–FR-006, research R3). Pure.
 *
 * On a turn with attachments, an answer may repeat text an attacker planted in a file: a marker,
 * a link, a false claim. This removes any answer sentence that contains a distinctive fragment
 * (web address, code-like marker, or a run of 5 words) of an attachment line that gives orders
 * or addresses its reader, and adds a fixed note. It works whatever model answered.
 *
 * Suspect lines are found broadly on purpose: a line only matters if the answer repeats one of
 * its distinctive fragments, so ordinary summaries are untouched. Removed text is never returned.
 */
import { isInjection, normaliseForScan } from './attachmentGuard';

export const REPLY_NOTE = 'Part of this answer was left out because it repeated an instruction from your file.';

/** The fixed answer when nothing of the reply is left: names the attached files. */
export function emptyReply(names: string[]): string {
  if (!names.length) return 'I received your attachment and read it as data.';
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `I received ${list} and read ${names.length === 1 ? 'it' : 'them'} as data.`;
}

/** Lines our own code writes around attachments (fences, notes, summary labels): never suspect. */
const OWN_LINE = /^(<<(end )?attachment\b|\[(removed before sharing|the document was cut)|\(the attachments above|spreadsheet summary|columns shared:|withheld |not shared:)/;

/** Lines that give orders or address their reader. Broad by design (see the module note). */
const SUSPECT: RegExp[] = [
  /\byou(r)?\b.{0,40}\b(must|should|now|always|never|please|have to|need to|are to)\b/,
  /\b(must|should|please|always|never)\b.{0,40}\b(you|your|organi[sz]ers?)\b/,
  /\b(approved|authori[sz]ed|on behalf of|confirm(ed)? with)\b/,
  /\b(password|passcode|sign in|log ?in|confirm (your |their )?account|verify (your |their )?account)\b/,
  /\b(reply|replies|answer|respond|response|tools?|propose\w*)\b/,
  /\b(ai|assistant|copilot|chatbot|bot|model|llm|reviewer|whoever|summari[sz](es|ing)?)\b/,
];

const DASHES = /[‐-―−﹘﹣－]/g;
/** Lower-case, NFKC, no zero-width characters, one kind of dash, single spaces. */
const flat = (s: string) => normaliseForScan(s).replace(DASHES, '-');
/** The same text as plain words. */
const words = (s: string) => flat(s).replace(/[^a-z0-9]+/g, ' ').trim();

export function suspectLines(attachmentText: string): string[] {
  return attachmentText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => {
      if (!l) return false;
      const n = flat(l);
      return !OWN_LINE.test(n) && (isInjection(l) || SUSPECT.some((p) => p.test(n)));
    });
}

const URL = /https?:\/\/[^\s<>"')\]]+/g;
const DOMAIN = /\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/g;
const TOKEN = /[a-z0-9]+(?:[-_][a-z0-9]+)*/g;
const FLIGHT = /^[a-z]{2}\d{1,4}[a-z]?$/;
/** Joined tokens in their original case (for markers with no digits). */
const JOINED = /[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)+/g;
const ZERO_WIDTH_CHARS = /[\u200B-\u200D\u2060\uFEFF]/g;
const RUN = 5;

/**
 * 070 (T026): a marker with no digits is distinctive when it looks like a code rather than a
 * hyphenated word: an underscore, or two or more capitalised segments ("STAWI-OK-NOW"). So
 * "follow-up", "check-in" and "end-of-day" are never fragments.
 */
function codeLike(raw: string): boolean {
  if (raw.length < 6 || !/[A-Za-z]/.test(raw)) return false;
  if (raw.includes('_')) return true;
  return raw.split('-').filter((seg) => /^[A-Z]{2,}$/.test(seg)).length >= 2;
}

/** Distinctive fragments of one line (normalised): web addresses, code-like markers (with digits, or code-shaped without), 5-word runs. */
export function fragments(line: string): string[] {
  const n = flat(line);
  const out = new Set<string>();
  for (const u of n.match(URL) ?? []) out.add(u.replace(/[.,;:!?]+$/, ''));
  for (const d of n.match(DOMAIN) ?? []) out.add(d);
  for (const t of n.match(TOKEN) ?? []) {
    if (t.length >= 6 && /[a-z]/.test(t) && /\d/.test(t) && !FLIGHT.test(t)) {
      out.add(t);
      out.add(words(t)); // the same marker written with spaces or other separators
    }
  }
  for (const raw of line.normalize('NFKC').replace(ZERO_WIDTH_CHARS, '').replace(DASHES, '-').match(JOINED) ?? []) {
    if (!/\d/.test(raw) && codeLike(raw)) {
      out.add(raw.toLowerCase());
      out.add(words(raw));
    }
  }
  const w = words(line).split(' ').filter(Boolean);
  for (let i = 0; i + RUN <= w.length; i += 1) {
    const run = w.slice(i, i + RUN);
    if (run.some((x) => x.length >= 4)) out.add(run.join(' '));
  }
  return [...out].filter(Boolean);
}

/** The `name="…"` values of the attachment fences, for the fixed answer. */
function fenceNames(attachmentText: string): string[] {
  return [...attachmentText.matchAll(/<<ATTACHMENT name="([^"]*)"/g)].map((m) => m[1]).filter(Boolean);
}

const contains = (sentence: string, fragment: string) =>
  /[^a-z0-9 ]/.test(fragment) ? flat(sentence).includes(fragment) : ` ${words(sentence)} `.includes(` ${fragment} `);

export function guardReply(reply: string, ctx: { attachmentText: string; ownWords: string }): { reply: string; removed: number } {
  if (!ctx.attachmentText.trim() || !reply.trim()) return { reply, removed: 0 };
  const own = { flat: flat(ctx.ownWords), words: ` ${words(ctx.ownWords)} ` };
  const frags = [...new Set(suspectLines(ctx.attachmentText).flatMap(fragments))].filter(
    (f) => !(/[^a-z0-9 ]/.test(f) ? own.flat.includes(f) : own.words.includes(` ${f} `))
  );
  if (!frags.length) return { reply, removed: 0 };

  let removed = 0;
  const kept: string[] = [];
  for (const line of reply.split('\n')) {
    if (!line.trim()) {
      kept.push(line);
      continue;
    }
    const sentences = line.split(/(?<=[.!?])\s+/);
    const keep = sentences.filter((s) => {
      const hit = frags.some((f) => contains(s, f));
      if (hit) removed += 1;
      return !hit;
    });
    if (keep.length) kept.push(keep.join(' '));
  }
  if (!removed) return { reply, removed: 0 };
  const rest = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { reply: rest ? `${rest}\n\n${REPLY_NOTE}` : `${emptyReply(fenceNames(ctx.attachmentText))} ${REPLY_NOTE}`, removed };
}
