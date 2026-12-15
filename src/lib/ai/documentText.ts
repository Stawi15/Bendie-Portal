import 'server-only';
import { inflateRawSync } from 'node:zlib';
import { extractText, getDocumentProxy, getResolvedPDFJS } from 'unpdf';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import { capText, inspectZip, stripHiddenRuns, zipDataStart, MAX_UNPACKED_BYTES, type DocumentKind, type ZipEntry } from './documentImport';
import { blankIds, guardText } from './attachmentGuard';
import type { Finding } from './attachments';

/**
 * Feature 055 — the text of an uploaded document, on the server. PDF: the text layer only
 * (unpdf; scanned pages have none). DOCX: the document text (mammoth; no macros or links are
 * run or followed). TXT: UTF-8. The text is capped (documentImport.MAX_TEXT_CHARS) and nothing
 * is kept after the request.
 *
 * Feature 067a — hardened reading for every caller: encrypted files refused, PDFs over 50 pages
 * refused, DOCX unpacked-size/ratio caps checked before anything is inflated (and each part
 * inflated with a hard output cap), hidden text dropped (PDF: white, under 2 pt, off-page or
 * invisible; DOCX: hidden, under 2 pt or white runs), and a 15-second limit.
 * `readAttachment` adds the injection guard and location-only findings for the Copilot.
 */
export type DocumentTextReason = 'no_text' | 'bad_file' | 'password_protected' | 'too_many_pages' | 'unpacked_too_large' | 'too_slow';

export class DocumentTextError extends Error {
  constructor(public reason: DocumentTextReason) {
    super(reason);
  }
}

export const MAX_PDF_PAGES = 50;
export const READ_TIMEOUT_MS = 15_000;

/** Text split into located lines ("page 3", "paragraph 4", "line 12"). */
type Located = { lines: string[]; where: string[]; pages?: number; hidden: Finding[] };

const WHITE = 0.95;

function isWhite(arg: unknown): boolean {
  if (typeof arg === 'string' && /^#[0-9a-f]{6}$/i.test(arg)) {
    const v = [1, 3, 5].map((i) => parseInt(arg.slice(i, i + 2), 16) / 255);
    return v.every((x) => x >= WHITE);
  }
  if (Array.isArray(arg) || ArrayBuffer.isView(arg)) {
    const v = Array.from(arg as ArrayLike<number>).map((x) => (x > 1 ? x / 255 : x));
    return v.length > 0 && v.every((x) => x >= WHITE);
  }
  return false;
}

async function readPdf(bytes: Uint8Array): Promise<Located> {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>;
  try {
    pdf = await getDocumentProxy(new Uint8Array(bytes));
  } catch (err) {
    if ((err as { name?: string })?.name === 'PasswordException') throw new DocumentTextError('password_protected');
    throw new DocumentTextError('bad_file');
  }
  try {
    if (pdf.numPages > MAX_PDF_PAGES) throw new DocumentTextError('too_many_pages');
    const { OPS } = await getResolvedPDFJS();
    const showOps = new Set([OPS.showText, OPS.showSpacedText, OPS.nextLineShowText, OPS.nextLineSetSpacingShowText]);
    const lines: string[] = [];
    const where: string[] = [];
    const hidden: Finding[] = [];
    for (let n = 1; n <= pdf.numPages; n += 1) {
      const page = await pdf.getPage(n);
      const [x0, y0, x1, y1] = page.view;
      // Strings drawn in white or in invisible render mode (3), from the operator list.
      const ops = await page.getOperatorList();
      const unseen = new Set<string>();
      let white = false;
      let invisible = false;
      ops.fnArray.forEach((fn, i) => {
        const args = ops.argsArray[i] as unknown[];
        if (fn === OPS.setFillRGBColor || fn === OPS.setFillGray || fn === OPS.setFillCMYKColor) {
          white = fn === OPS.setFillCMYKColor ? Array.isArray(args) && args.slice(0, 4).every((x) => Number(x) <= 0.05) : isWhite(args?.[0] ?? args);
        } else if (fn === OPS.setTextRenderingMode) {
          invisible = Number(args?.[0]) === 3;
        } else if (showOps.has(fn) && (white || invisible)) {
          const glyphs = (args?.find((a) => Array.isArray(a)) ?? []) as Array<{ unicode?: string } | number>;
          const s = glyphs.map((g) => (typeof g === 'object' && g ? (g.unicode ?? '') : '')).join('').trim();
          if (s) unseen.add(s);
        }
      });
      const content = await page.getTextContent();
      let current = '';
      let dropped = false;
      for (const item of content.items as Array<{ str?: string; transform?: number[]; height?: number; hasEOL?: boolean }>) {
        const str = item.str ?? '';
        const t = item.transform ?? [1, 0, 0, 1, 0, 0];
        const size = Math.max(Math.hypot(t[2], t[3]), item.height ?? 0);
        const offPage = t[4] < x0 - 1 || t[4] > x1 + 1 || t[5] < y0 - 1 || t[5] > y1 + 1;
        const tiny = str.trim() !== '' && size < 2;
        if (str.trim() && (tiny || offPage || unseen.has(str.trim()))) {
          dropped = true;
        } else {
          current += str;
        }
        if (item.hasEOL) {
          lines.push(current);
          where.push(`page ${n}`);
          current = '';
        }
      }
      if (current) {
        lines.push(current);
        where.push(`page ${n}`);
      }
      lines.push('');
      where.push(`page ${n}`);
      if (dropped && hidden.length < 50) hidden.push({ kind: 'hidden', where: `page ${n}` });
      page.cleanup();
    }
    return { lines, where, pages: pdf.numPages, hidden };
  } finally {
    // The serverless pdf.js build has cleanup() but not always destroy().
    const doc = pdf as unknown as { destroy?: () => Promise<void>; cleanup?: () => Promise<void> };
    void (doc.destroy ?? doc.cleanup)?.call(doc)?.catch(() => undefined);
  }
}

/** Inflates one ZIP entry with a hard output cap (a lying size header can't blow up memory). */
function inflateEntry(bytes: Uint8Array, entry: ZipEntry, budget: { left: number }): Buffer {
  const start = zipDataStart(bytes, entry);
  if (start < 0) throw new DocumentTextError('bad_file');
  const data = bytes.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) {
    if (data.length > budget.left) throw new DocumentTextError('unpacked_too_large');
    budget.left -= data.length;
    return Buffer.from(data);
  }
  if (entry.method !== 8) throw new DocumentTextError('bad_file');
  try {
    const out = inflateRawSync(data, { maxOutputLength: Math.max(1, budget.left) });
    budget.left -= out.length;
    return out;
  } catch (err) {
    if ((err as { code?: string })?.code === 'ERR_BUFFER_TOO_LARGE') throw new DocumentTextError('unpacked_too_large');
    throw new DocumentTextError('bad_file');
  }
}

async function readDocx(bytes: Uint8Array): Promise<Located> {
  const zip = inspectZip(bytes);
  if (!zip.ok) throw new DocumentTextError(zip.reason);
  // Rebuild the package from its XML parts only, each inflated here with a cap, so mammoth never
  // inflates the uploaded streams itself. Media and embedded objects are left out.
  const budget = { left: MAX_UNPACKED_BYTES };
  const clean = new JSZip();
  let hidden: Finding[] = [];
  for (const entry of zip.entries) {
    if (entry.name.endsWith('/') || !/\.(xml|rels)$/i.test(entry.name)) continue;
    let content = inflateEntry(bytes, entry, budget).toString('utf8');
    if (entry.name === 'word/document.xml') {
      const r = stripHiddenRuns(content);
      content = r.xml;
      hidden = r.paragraphs.slice(0, 50).map((p) => ({ kind: 'hidden', where: `paragraph ${p}` }));
    }
    clean.file(entry.name, content);
  }
  if (!clean.file('word/document.xml')) throw new DocumentTextError('bad_file');
  const buffer = await clean.generateAsync({ type: 'nodebuffer' });
  const out = await mammoth.extractRawText({ buffer });
  const lines = out.value.split('\n');
  return { lines, where: lines.map((_, i) => `line ${i + 1}`), hidden };
}

function readTxt(bytes: Uint8Array): Located {
  const lines = new TextDecoder('utf-8', { fatal: false }).decode(bytes).replace(/\r\n?/g, '\n').split('\n');
  return { lines, where: lines.map((_, i) => `line ${i + 1}`), hidden: [] };
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new DocumentTextError('too_slow')), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

async function locate(kind: DocumentKind, bytes: Uint8Array): Promise<Located> {
  try {
    return await withTimeout(kind === 'pdf' ? readPdf(bytes) : kind === 'docx' ? readDocx(bytes) : Promise.resolve(readTxt(bytes)), READ_TIMEOUT_MS);
  } catch (err) {
    if (err instanceof DocumentTextError) throw err;
    throw new DocumentTextError('bad_file');
  }
}

function assertHasText(raw: string, pages?: number) {
  // A scanned PDF has (almost) no text layer: fewer than ~20 letters per page.
  const letters = (raw.match(/\p{L}/gu) ?? []).length;
  if (letters < Math.max(20, (pages ?? 1) * 20)) throw new DocumentTextError('no_text');
}

/** 055/056 callers: the visible text, capped. */
export async function documentText(kind: DocumentKind, bytes: Uint8Array): Promise<{ text: string; truncated: boolean; pages?: number }> {
  if (kind === 'pdf') {
    // Checks (encryption, pages, hidden text) via the located reader; the 055 text stays as before
    // (unpdf's merged text) unless hidden text was found, in which case only visible lines are used.
    const located = await locate(kind, bytes);
    let raw = located.lines.join('\n');
    if (!located.hidden.length) {
      try {
        raw = (await withTimeout(extractText(new Uint8Array(bytes), { mergePages: true }), READ_TIMEOUT_MS)).text;
      } catch {
        /* keep the located text */
      }
    }
    assertHasText(raw, located.pages);
    return { ...capText(raw), pages: located.pages };
  }
  const located = await locate(kind, bytes);
  const raw = located.lines.join('\n');
  assertHasText(raw);
  return capText(raw);
}

/** 067a: a Copilot attachment — visible text with lines aimed at the AI removed, and findings. */
export async function readAttachment(
  kind: DocumentKind,
  bytes: Uint8Array,
  maxChars?: number
): Promise<{ text: string; truncated: boolean; pages?: number; findings: Finding[] }> {
  const located = await locate(kind, bytes);
  assertHasText(located.lines.join('\n'), located.pages);
  return guardLocated(located, maxChars);
}

/** 067a: pasted text — same guard and cap, located by line. */
export function readPasted(text: string, maxChars?: number): { text: string; truncated: boolean; findings: Finding[]; blankedIds: number } {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  return guardLocated({ lines, where: lines.map((_, i) => `line ${i + 1}`), hidden: [] }, maxChars);
}

function guardLocated(located: Located, maxChars?: number) {
  const guarded = guardText(located.lines.join('\n'), (i) => located.where[i] ?? `line ${i + 1}`);
  // 067c: passport- and ID-like numbers are hidden before the text is shown or sent to the AI (FR-013).
  const blanked = blankIds(guarded.text);
  const capped = capText(blanked.text.replace(/\n{3,}/g, '\n\n'), maxChars);
  const findings = [...located.hidden, ...guarded.findings].slice(0, 50);
  return { text: capped.text, truncated: capped.truncated, ...(located.pages ? { pages: located.pages } : {}), findings, blankedIds: blanked.count };
}
