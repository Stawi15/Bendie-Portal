'use client';

import { useEffect, useState } from 'react';
import type { ImportColumn } from './documentImport';

/**
 * Feature 055 — whether "Read a document" is offered in import windows for an organisation
 * (Copilot configured + the organisation's switch). Asked once and reused for 10 minutes per
 * organisation, like the Copilot's own availability (049b); failures aren't kept.
 */
const cache = new Map<string, { at: number; on: Promise<boolean> }>();
const TTL_MS = 10 * 60_000;

function available(organizationId: string): Promise<boolean> {
  const hit = cache.get(organizationId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.on;
  const on = fetch(`/api/organizations/${organizationId}/ai-import`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((j: { enabled?: boolean }) => j.enabled === true);
  cache.set(organizationId, { at: Date.now(), on });
  on.catch(() => cache.delete(organizationId));
  return on;
}

export function useDocumentImportAvailable(organizationId: string | null | undefined, wanted: boolean): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setOn(false);
    if (!organizationId || !wanted) return;
    available(organizationId)
      .then((v) => !cancelled && setOn(v))
      .catch(() => !cancelled && setOn(false));
    return () => {
      cancelled = true;
    };
  }, [organizationId, wanted]);
  return on;
}

export type DocumentReadResult = {
  headers: string[];
  rows: Record<string, string>[];
  sources: string[];
  unverified: string[][];
  notImported: string[];
  truncated: boolean;
  cutRows: boolean;
  documentName: string;
};

/** Plain-language messages for the route's error codes. */
export function documentReadError(code: string | undefined, itemLabel: string): string {
  switch (code) {
    case 'too_large':
      return 'That document is too large. Choose a file up to 10 MB, or paste the part you need.';
    case 'bad_type':
      return 'Choose a PDF, Word (.docx) or text (.txt) file. Spreadsheets go in “Upload file”.';
    case 'bad_file':
      return 'We couldn’t read that file. Check it opens on your computer, or paste its text instead.';
    case 'password_protected':
      return 'This file is password-protected. Remove the password, or paste the text instead.';
    case 'too_many_pages':
      return 'That PDF has more than 50 pages. Split it, or paste the part you need.';
    case 'unpacked_too_large':
      return 'That file unpacks to more than 50 MB, so it wasn’t opened. Save a smaller copy, or paste the text instead.';
    case 'too_slow':
      return 'That file took too long to read. Try a smaller file, or paste the text instead.';
    case 'copilot_unavailable':
      return 'Copilot is unavailable right now. Try again in a few minutes.';
    case 'no_text':
      return 'This PDF has no text to read (it may be a scan). Scanned documents aren’t supported yet; paste the text instead.';
    case 'nothing_found':
      return `Copilot didn’t find any ${itemLabel} in this document.`;
    case 'copilot_limit':
      return 'This organisation has reached its Copilot limit for this month. A Stawi admin can raise it.';
    case 'copilot_busy':
      return 'Copilot is busy. Try again in a few seconds.';
    case 'copilot_off':
      return 'Copilot isn’t switched on for this organisation.';
    default:
      return 'Copilot couldn’t read the document right now. Try again, or use a spreadsheet instead.';
  }
}

export async function readDocument(
  organizationId: string,
  input: { file?: File; text?: string },
  meta: { columns: ImportColumn[]; example?: Record<string, string>; itemLabel: string; screen: string; eventId?: string | null }
): Promise<{ ok: true; result: DocumentReadResult } | { ok: false; message: string }> {
  const form = new FormData();
  if (input.file) form.set('file', input.file);
  else form.set('text', input.text ?? '');
  form.set('columns', JSON.stringify(meta.columns.map(({ key, label, required }) => ({ key, label, required: !!required }))));
  if (meta.example) form.set('example', JSON.stringify(meta.example));
  form.set('itemLabel', meta.itemLabel);
  form.set('screen', meta.screen);
  if (meta.eventId) form.set('eventId', meta.eventId);
  try {
    const res = await fetch(`/api/organizations/${organizationId}/ai-import`, { method: 'POST', body: form });
    const json = (await res.json().catch(() => null)) as (DocumentReadResult & { error?: string }) | null;
    if (!res.ok || !json || json.error) return { ok: false, message: documentReadError(json?.error, meta.itemLabel) };
    return { ok: true, result: json };
  } catch {
    return { ok: false, message: documentReadError(undefined, meta.itemLabel) };
  }
}
