'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { SheetColumnsPanel } from '@/components/copilot/SheetColumnsPanel';
import { FindingsList, findingsHeadline } from '@/components/copilot/FindingsList';
import { ATTACHMENT_CAPS, attachmentKindOf, refusedReasonOf, type Attachment, type RefusedReason, type DocumentAttachment, type Finding, type SheetAttachment } from '@/lib/ai/attachments';
import { defaultDecisions, summarise, withColumnLetters, type ColumnDecision } from '@/lib/ai/sheetSummary';
import { userLimitMessage } from '@/lib/ai/chain';
import { analysisSheetFrom, type AnalysisSheet } from '@/lib/ai/analysis/load';
import { documentReadError } from '@/lib/ai/useDocumentImport';
import type { ParsedSheet, ParsedWorkbook } from '@/lib/spreadsheetImport';

/*
 * Feature 067a — Copilot attachments in the drawer (FR-001–FR-004, FR-016).
 * Documents and pasted text are read by the server route (cleaned text + findings, no AI call);
 * spreadsheets are read and summarised here in the browser and their rows never leave it.
 */

/** `lettered`: the file had no heading row, so columns are named "Column A"… (T029). */
export type CopilotSheet = ParsedSheet & { lettered: boolean };
export type SheetState = { workbook: { filename: string; sheets: CopilotSheet[] }; tab: number; decisions: Record<string, ColumnDecision> };
export type TrayItem = {
  id: string;
  name: string;
  source: 'document' | 'sheet' | 'paste';
  size?: number;
  status: 'reading' | 'ready' | 'refused';
  error?: string;
  /** T030: the fixed reason sent to the Copilot (never the file's content). */
  reason?: RefusedReason;
  doc?: DocumentAttachment;
  sheet?: SheetState;
  /** Worked out once whenever the sheet, tab or ticks change (never on every render). */
  summary?: SheetAttachment;
  /** 067c: ID-like numbers the attachments route hid in this document's text. */
  blankedIds?: number;
};

const formatSize = (n?: number) => (n === undefined ? '' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1024 * 1024)).toFixed(1)} MB`);
const uid = () => Math.random().toString(36).slice(2, 10);

function readError(code: string | undefined, minutes?: number): string {
  if (code === 'copilot_user_limit') return userLimitMessage(minutes);
  if (code === 'bad_type') return 'Attach a CSV, Excel (.xlsx), PDF, Word (.docx) or text (.txt) file.';
  if (code === 'document_too_large') return 'Documents over 4 MB can’t be read yet. Paste the part you need, or save a smaller copy.';
  return documentReadError(code, 'items');
}

/** The sheet summary for the chosen tab and column decisions (never contains rows). */
function summaryFor(name: string, sheet: SheetState): SheetAttachment {
  const s = sheet.workbook.sheets[sheet.tab];
  return summarise({ name, tab: s.name, headers: s.headers, rows: s.rows, rowNumbers: s.rowNumbers, formulaCells: s.formulaCells, decisions: sheet.decisions });
}

/** 067c: how many ID-like numbers were hidden across the ready documents (for the sort card's note). */
export const blankedIdsOf = (items: TrayItem[]) => items.reduce((n, i) => n + (i.status === 'ready' ? (i.blankedIds ?? 0) : 0), 0);

/** 067b: the ready sheets as analysis sources (shared columns only), handed to the Copilot on send. */
export function analysisSheetsOf(items: TrayItem[]): AnalysisSheet[] {
  return items.flatMap((i) => (i.status === 'ready' && i.sheet && i.summary ? [analysisSheetFrom(i.sheet.workbook.sheets[i.sheet.tab], i.summary)] : []));
}

export function findingsOf(item: TrayItem): Finding[] {
  return item.doc?.findings ?? item.summary?.findings ?? [];
}

/** Reads a spreadsheet in a worker; terminating it is a real stop after the time limit (FR-008). */
class SheetReadError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
  }
}

function parseInWorker(file: File): Promise<ParsedWorkbook> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../../lib/sheetParse.worker.ts', import.meta.url));
    const timer = window.setTimeout(() => {
      worker.terminate();
      reject(new SheetReadError('That file took too long to read. Try a smaller file, or save it as CSV.', 'too_slow'));
    }, ATTACHMENT_CAPS.readMs);
    const done = () => {
      window.clearTimeout(timer);
      worker.terminate();
    };
    worker.onmessage = (e: MessageEvent<{ ok: true; workbook: ParsedWorkbook } | { ok: false; code?: string; message: string }>) => {
      done();
      if (e.data.ok) resolve(e.data.workbook);
      else reject(new SheetReadError(e.data.message, e.data.code));
    };
    worker.onerror = () => {
      done();
      reject(new SheetReadError('We couldn’t read that file. Check it opens on your computer.', 'unreadable'));
    };
    worker.postMessage(file);
  });
}

/** Attachment state for one drawer: add, read, remove, build the payload, clear. */
export function useAttachmentTray(eventId: string) {
  const [items, setItems] = useState<TrayItem[]>([]);
  const generation = useRef(0);

  const update = useCallback((id: string, patch: Partial<TrayItem>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i))), []);

  const readDocument = useCallback(
    async (id: string, body: FormData | { text: string }) => {
      const gen = generation.current;
      try {
        const res = await fetch(`/api/events/${eventId}/copilot/attachments`, {
          method: 'POST',
          ...(body instanceof FormData ? { body } : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
        });
        const json = (await res.json().catch(() => null)) as (Omit<DocumentAttachment, 'type'> & { error?: string; retryAfterMinutes?: number; blankedIds?: number }) | null;
        if (gen !== generation.current) return;
        // A 413 from the hosting platform itself has no JSON body.
        if (res.status === 413 && !json) return update(id, { status: 'refused', error: readError('document_too_large'), reason: 'too_large' });
        if (!res.ok || !json || json.error) return update(id, { status: 'refused', error: readError(json?.error, json?.retryAfterMinutes), reason: refusedReasonOf(json?.error) });
        update(id, {
          status: 'ready',
          doc: { type: 'document', name: json.name, kind: json.kind, text: json.text, truncated: json.truncated, findings: json.findings ?? [], ...(json.pages ? { pages: json.pages } : {}) },
          blankedIds: typeof json.blankedIds === 'number' ? json.blankedIds : 0,
        });
      } catch {
        if (gen === generation.current) update(id, { status: 'refused', error: readError(undefined), reason: 'unreadable' });
      }
    },
    [eventId, update]
  );

  const readSheet = useCallback(
    async (id: string, file: File) => {
      const gen = generation.current;
      try {
        const parsed = await parseInWorker(file);
        if (gen !== generation.current) return;
        const workbook = { filename: parsed.filename, sheets: parsed.sheets.map((s) => withColumnLetters(s)) };
        const sheet = { workbook, tab: 0, decisions: defaultDecisions(workbook.sheets[0].headers) };
        update(id, { status: 'ready', sheet, summary: summaryFor(file.name, sheet) });
      } catch (err) {
        if (gen !== generation.current) return;
        update(id, {
          status: 'refused',
          error: err instanceof Error ? err.message : 'We couldn’t read that file. Check it opens on your computer.',
          reason: refusedReasonOf(err instanceof SheetReadError ? err.code : undefined),
        });
      }
    },
    [update]
  );

  const room = (count: number, adding: number) => {
    if (count + adding <= ATTACHMENT_CAPS.perMessage) return true;
    toast.error(`You can attach up to ${ATTACHMENT_CAPS.perMessage} files per message.`);
    return false;
  };

  const addFiles = useCallback(
    (files: File[]) => {
      if (!files.length || !room(items.length, files.length)) return;
      // T031: the same file (name and size) twice in one message is refused, not read again.
      const seen = new Set(items.filter((i) => i.source !== 'paste').map((i) => `${i.name}\u0000${i.size}`));
      const added: TrayItem[] = files.map((f) => {
        const key = `${f.name}\u0000${f.size}`;
        if (seen.has(key)) return { id: uid(), name: f.name, source: attachmentKindOf(f.name) ?? 'document', size: f.size, status: 'refused', error: 'This file is already attached.', reason: 'duplicate' };
        seen.add(key);
        const kind = attachmentKindOf(f.name);
        if (!kind) return { id: uid(), name: f.name, source: 'document', size: f.size, status: 'refused', error: readError('bad_type'), reason: 'wrong_type' };
        if (f.size > ATTACHMENT_CAPS.fileBytes) return { id: uid(), name: f.name, source: kind, size: f.size, status: 'refused', error: readError('too_large'), reason: 'too_large' };
        // Documents are uploaded to the server, whose hosting accepts about 4.5 MB per request.
        if (kind === 'document' && f.size > ATTACHMENT_CAPS.documentUploadBytes) return { id: uid(), name: f.name, source: kind, size: f.size, status: 'refused', error: readError('document_too_large'), reason: 'too_large' };
        return { id: uid(), name: f.name, source: kind, size: f.size, status: 'reading' };
      });
      setItems((list) => [...list, ...added]);
      added.forEach((item, i) => {
        if (item.status !== 'reading') return;
        if (item.source === 'sheet') void readSheet(item.id, files[i]);
        else {
          const form = new FormData();
          form.append('file', files[i]);
          void readDocument(item.id, form);
        }
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, readDocument, readSheet]
  );

  const addPaste = useCallback(
    (text: string) => {
      if (!room(items.length, 1)) return;
      const id = uid();
      setItems((list) => [...list, { id, name: 'Pasted text', source: 'paste', size: new Blob([text]).size, status: 'reading' }]);
      void readDocument(id, { text });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items.length, readDocument]
  );

  const remove = useCallback((id: string) => setItems((list) => list.filter((i) => i.id !== id)), []);
  const clear = useCallback(() => {
    generation.current += 1; // late answers for removed items are ignored
    setItems([]);
  }, []);
  const setSheet = useCallback((id: string, sheet: SheetState) => setItems((list) => list.map((i) => (i.id === id ? { ...i, sheet, summary: summaryFor(i.name, sheet) } : i))), []);

  // Refused files go too, as name and reason only, so the Copilot can say they weren't shared (T030).
  const payload = useMemo<Attachment[]>(
    () =>
      items
        .map((i): Attachment | undefined =>
          i.status === 'refused' ? { type: 'refused', name: i.name, reason: i.reason ?? 'unreadable', findings: [] } : i.status === 'ready' ? (i.doc ?? i.summary) : undefined
        )
        .filter((a): a is Attachment => !!a),
    [items]
  );

  return {
    items,
    payload,
    /** At least one attachment that will actually be shared. */
    hasUsable: items.some((i) => i.status === 'ready'),
    reading: items.some((i) => i.status === 'reading'),
    hasDocument: items.some((i) => i.status === 'ready' && (i.source === 'document' || i.source === 'paste')),
    addFiles,
    addPaste,
    remove,
    clear,
    setSheet,
  };
}

const ICONS: Record<TrayItem['source'], string> = { document: 'description', sheet: 'table_chart', paste: 'content_paste' };

export function AttachmentChips({ tray }: { tray: ReturnType<typeof useAttachmentTray> }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  if (!tray.items.length) return null;
  return (
    <div className="space-y-2" aria-label="Attachments">
      <ul className="flex flex-wrap gap-1.5">
        {tray.items.map((item) => {
          const findings = item.status === 'ready' ? findingsOf(item) : [];
          const isOpen = expanded === item.id;
          const canExpand = item.status === 'ready' && (item.source === 'sheet' || findings.length > 0);
          return (
            <li key={item.id} className="max-w-full">
              <div
                className={`inline-flex max-w-full items-center gap-1.5 rounded-ui-md border px-2 py-1 text-xs ${
                  item.status === 'refused' ? 'border-status-blocking-border bg-status-blocking-bg text-status-blocking-fg' : 'border-outline-variant bg-surface-container-low text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {item.status === 'refused' ? 'block' : ICONS[item.source]}
                </span>
                {canExpand ? (
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : item.id)}
                    aria-expanded={isOpen}
                    className="truncate max-w-[180px] font-medium underline-offset-2 hover:underline"
                    title={item.source === 'sheet' ? 'Choose the columns shared with Copilot' : 'Show what was found'}
                  >
                    {item.name}
                  </button>
                ) : (
                  <span className="truncate max-w-[180px] font-medium">{item.name}</span>
                )}
                {item.size !== undefined && item.status !== 'refused' && <span className="text-on-surface-variant tabular-nums">{formatSize(item.size)}</span>}
                {item.status === 'reading' && (
                  <span className="inline-flex items-center gap-1 text-on-surface-variant">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary motion-safe:animate-pulse" aria-hidden="true" />
                    Reading…
                  </span>
                )}
                {item.status === 'ready' && item.doc?.truncated && (
                  <span className="text-on-surface-variant" title="Long documents are cut so the question fits what the AI can take at once. Paste the part you need to share a later section.">
                    Only the start is shared
                  </span>
                )}
                {findings.length > 0 && (
                  <span className="material-symbols-outlined text-[16px] text-status-warning-fg" aria-label={`Warning: ${findingsHeadline(findings)}`} title={findingsHeadline(findings)} role="img">
                    warning
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    tray.remove(item.id);
                    if (isOpen) setExpanded(null);
                  }}
                  aria-label={`Remove ${item.name}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-ui-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
              {item.status === 'refused' && item.error && <p className="mt-1 text-[11px] text-status-blocking-fg">{item.error}</p>}
            </li>
          );
        })}
      </ul>
      {tray.items.map((item) => {
        if (expanded !== item.id || item.status !== 'ready') return null;
        if (item.sheet) return <SheetColumnsPanel key={item.id} item={item} onChange={(sheet) => tray.setSheet(item.id, sheet)} />;
        return <FindingsList key={item.id} findings={findingsOf(item)} />;
      })}
    </div>
  );
}
