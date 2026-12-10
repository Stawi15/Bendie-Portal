'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { StatusBadge } from '@/components/data/StatusBadge';
import { SheetColumnsPanel } from '@/components/copilot/SheetColumnsPanel';
import { ATTACHMENT_CAPS, attachmentKindOf, type Attachment, type DocumentAttachment, type Finding } from '@/lib/ai/attachments';
import { defaultDecisions, summarise, type ColumnDecision } from '@/lib/ai/sheetSummary';
import { documentReadError } from '@/lib/ai/useDocumentImport';
import { MAX_COPILOT_COLUMNS, parseSpreadsheetFile, SpreadsheetImportError, type ParsedWorkbook } from '@/lib/spreadsheetImport';

/*
 * Feature 067a — Copilot attachments in the drawer (FR-001–FR-004, FR-016).
 * Documents and pasted text are read by the server route (cleaned text + findings, no AI call);
 * spreadsheets are read and summarised here in the browser and their rows never leave it.
 */

type SheetState = { workbook: ParsedWorkbook; tab: number; decisions: Record<string, ColumnDecision> };
export type TrayItem = {
  id: string;
  name: string;
  source: 'document' | 'sheet' | 'paste';
  size?: number;
  status: 'reading' | 'ready' | 'refused';
  error?: string;
  doc?: DocumentAttachment;
  sheet?: SheetState;
};

const formatSize = (n?: number) => (n === undefined ? '' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1024 * 1024)).toFixed(1)} MB`);
const uid = () => Math.random().toString(36).slice(2, 10);

function readError(code: string | undefined, minutes?: number): string {
  if (code === 'copilot_user_limit') return `You’ve reached your Copilot limit for now. Try again in ${minutes ?? 10} minute${minutes === 1 ? '' : 's'}.`;
  if (code === 'bad_type') return 'Attach a CSV, Excel (.xlsx), PDF, Word (.docx) or text (.txt) file.';
  return documentReadError(code, 'items');
}

/** The sheet summary for the chosen tab and column decisions (never contains rows). */
export function sheetSummaryOf(item: TrayItem) {
  if (!item.sheet) return null;
  const s = item.sheet.workbook.sheets[item.sheet.tab];
  return summarise({
    name: item.name,
    tab: s.name,
    headers: s.headers,
    rows: s.rows,
    rowNumbers: s.rowNumbers,
    formulaCells: s.formulaCells,
    decisions: item.sheet.decisions,
  });
}

export function findingsOf(item: TrayItem): Finding[] {
  return item.doc?.findings ?? sheetSummaryOf(item)?.findings ?? [];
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
        const json = (await res.json().catch(() => null)) as (Omit<DocumentAttachment, 'type'> & { error?: string; retryAfterMinutes?: number }) | null;
        if (gen !== generation.current) return;
        if (!res.ok || !json || json.error) return update(id, { status: 'refused', error: readError(json?.error, json?.retryAfterMinutes) });
        update(id, {
          status: 'ready',
          doc: { type: 'document', name: json.name, kind: json.kind, text: json.text, truncated: json.truncated, findings: json.findings ?? [], ...(json.pages ? { pages: json.pages } : {}) },
        });
      } catch {
        if (gen === generation.current) update(id, { status: 'refused', error: readError(undefined) });
      }
    },
    [eventId, update]
  );

  const readSheet = useCallback(
    async (id: string, file: File) => {
      const gen = generation.current;
      let timer: number | undefined;
      try {
        const timeout = new Promise<never>((_, reject) => {
          timer = window.setTimeout(() => reject(new SpreadsheetImportError('unreadable', 'That file took too long to read. Try a smaller file.')), ATTACHMENT_CAPS.readMs);
        });
        const workbook = await Promise.race([parseSpreadsheetFile(file, { maxColumns: MAX_COPILOT_COLUMNS }), timeout]);
        if (gen !== generation.current) return;
        const first = workbook.sheets[0];
        update(id, { status: 'ready', sheet: { workbook, tab: 0, decisions: defaultDecisions(first.headers) } });
      } catch (err) {
        if (gen !== generation.current) return;
        update(id, { status: 'refused', error: err instanceof SpreadsheetImportError ? err.message : 'We couldn’t read that file. Check it opens on your computer.' });
      } finally {
        window.clearTimeout(timer);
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
      const added: TrayItem[] = files.map((f) => {
        const kind = attachmentKindOf(f.name);
        if (!kind) return { id: uid(), name: f.name, source: 'document', size: f.size, status: 'refused', error: readError('bad_type') };
        if (f.size > ATTACHMENT_CAPS.fileBytes) return { id: uid(), name: f.name, source: kind, size: f.size, status: 'refused', error: readError('too_large') };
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
    [items.length, readDocument, readSheet]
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
  const setSheet = useCallback((id: string, sheet: SheetState) => update(id, { sheet }), [update]);

  const payload = useMemo<Attachment[]>(
    () => items.filter((i) => i.status === 'ready').map((i) => (i.doc ? i.doc : sheetSummaryOf(i))).filter((a): a is Attachment => !!a),
    [items]
  );

  return {
    items,
    payload,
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
                {item.status === 'ready' && item.doc?.truncated && <span className="text-on-surface-variant">Cut to fit</span>}
                {findings.length > 0 && (
                  <span className="material-symbols-outlined text-[16px] text-status-warning-fg" aria-label="Text aimed at the AI was found" role="img">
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

const FINDING_LABELS: Record<Finding['kind'], string> = { instruction: 'Text aimed at the AI', hidden: 'Hidden text', formula: 'Formula' };

/** Where text aimed at the AI was found (locations only). */
export function FindingsList({ findings }: { findings: Finding[] }) {
  if (!findings.length) return null;
  return (
    <div className="rounded-ui-md border border-status-warning-border bg-status-warning-bg p-2 text-xs text-status-warning-fg space-y-1">
      <p className="font-medium inline-flex items-center gap-1">
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          warning
        </span>
        Text aimed at the AI was found and will be ignored. It isn’t shared with Copilot.
      </p>
      <ul className="flex flex-wrap gap-1">
        {findings.map((f, i) => (
          <li key={i}>
            <StatusBadge.Neutral icon="location_on">{`${FINDING_LABELS[f.kind]}: ${f.where}`}</StatusBadge.Neutral>
          </li>
        ))}
      </ul>
    </div>
  );
}
