import 'server-only';
import { extractText } from 'unpdf';
import mammoth from 'mammoth';
import { capText, type DocumentKind } from './documentImport';

/**
 * Feature 055 — the text of an uploaded document, on the server. PDF: the text layer only
 * (unpdf; scanned pages have none). DOCX: the document text (mammoth; no macros or links are
 * run or followed). TXT: UTF-8. The text is capped (documentImport.MAX_TEXT_CHARS) and nothing
 * is kept after the request.
 */
export class DocumentTextError extends Error {
  constructor(public reason: 'no_text' | 'bad_file') {
    super(reason);
  }
}

export async function documentText(kind: DocumentKind, bytes: Uint8Array): Promise<{ text: string; truncated: boolean; pages?: number }> {
  let raw = '';
  let pages: number | undefined;
  try {
    if (kind === 'pdf') {
      const out = await extractText(bytes, { mergePages: true });
      raw = out.text;
      pages = out.totalPages;
    } else if (kind === 'docx') {
      const out = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      raw = out.value;
    } else {
      raw = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    }
  } catch {
    throw new DocumentTextError('bad_file');
  }
  // A scanned PDF has (almost) no text layer: fewer than ~20 letters per page.
  const letters = (raw.match(/\p{L}/gu) ?? []).length;
  if (letters < Math.max(20, (pages ?? 1) * 20)) throw new DocumentTextError('no_text');
  return { ...capText(raw), pages };
}
