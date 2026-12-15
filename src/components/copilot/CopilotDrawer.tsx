'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ProposalCard } from '@/components/copilot/ProposalCard';
import toast from 'react-hot-toast';
import { EVENT_SECTIONS } from '@/lib/eventSectionMeta';
import { StatusBadge } from '@/components/data/StatusBadge';
import { useCopilot } from '@/components/copilot/CopilotProvider';
import { AttachmentChips, analysisSheetsOf, blankedIdsOf, useAttachmentTray } from '@/components/copilot/AttachmentChips';
import { SortCard } from '@/components/copilot/SortCard';
import { AnalysisAnswer } from '@/components/copilot/AnalysisAnswer';
import { ATTACH_ACCEPT, pasteIsAttachment } from '@/lib/ai/attachments';
import { userLimitMessage } from '@/lib/ai/chain';

/*
 * Feature 036 — the Copilot drawer (doc 31, prototype). A non-modal side drawer:
 * the page stays usable, links in answers navigate within the event, Escape closes.
 * Replies are plain text (never HTML); drafts are labelled and copyable; links come
 * from the server's tool results only.
 *
 * Feature 067a: attach up to 3 files (button, drag and drop, or a long paste). Documents are
 * read by the server (cleaned, never stored); spreadsheets are summarised here and their rows
 * never leave the browser. Attachments are cleared after sending and when the drawer closes.
 */

const SUGGESTIONS = ['Is this event ready?', 'Which sessions clash?', 'Which speakers have no bio?', 'Where do I add emergency contacts?'];
const TOOL_LABELS: Record<string, string> = {
  get_event_summary: 'event details',
  get_event_readiness: 'readiness',
  list_speakers: 'speakers',
  get_agenda: 'agenda',
  check_schedule_conflicts: 'agenda clashes',
  find_page: 'pages',
  propose_speaker_updates: 'speakers (proposal)',
  propose_faqs: 'FAQs (proposal)',
  propose_event_details: 'event details (proposal)',
};
/** 067b: usage names are `plan_analysis:<source>:<ops>`; the panel only says it counted. */
const toolLabel = (t: string) => (t.startsWith('plan_analysis') ? 'event lists (counting)' : TOOL_LABELS[t] ?? t);

export function CopilotLauncher() {
  const c = useCopilot();
  if (!c?.enabled) return null;
  return (
    <button
      id="copilot-launcher"
      type="button"
      onClick={() => c.setOpen(!c.open)}
      aria-expanded={c.open}
      aria-controls="copilot-drawer"
      className="h-control inline-flex items-center gap-1.5 px-3 rounded-ui-md border border-outline-variant text-sm font-medium text-primary hover:bg-primary/5 flex-shrink-0"
    >
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        auto_awesome
      </span>
      Copilot
    </button>
  );
}

export function CopilotDrawer({ eventName }: { eventName: string | null }) {
  const { eventId } = useParams<{ eventId: string }>();
  const c = useCopilot();
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // 060: a step header's suggestion fills the box (not sent) and puts the cursor at its end.
  useEffect(() => {
    if (!c?.composed) return;
    setText(c.composed.text);
    window.setTimeout(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }, 50);
  }, [c?.composed]);
  const listRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const open = !!c?.enabled && !!c?.open;
  const tray = useAttachmentTray(eventId);
  const [dragging, setDragging] = useState(false);
  // Attachments never outlive the drawer: cleared on close or when Copilot becomes unavailable.
  const clearTray = tray.clear;
  useEffect(() => {
    if (!open) clearTray();
  }, [open, clearTray]);

  const [offset, setOffset] = useState(0);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) inputRef.current?.focus();
    // Closing returns focus to the Copilot button (keyboard users stay where they were).
    else if (wasOpen.current) document.getElementById('copilot-launcher')?.focus();
    wasOpen.current = open;
  }, [open]);
  // Sit beside a docked inspector (≥1280 px) instead of covering it (review 036 #3).
  useEffect(() => {
    if (!open) return;
    const measure = () => {
      const docked = document.querySelector<HTMLElement>('aside[data-shell-chrome][role="complementary"]');
      setOffset(docked && window.innerWidth >= 1280 ? Math.round(docked.getBoundingClientRect().width) : 0);
    };
    measure();
    const t = window.setInterval(measure, 500);
    window.addEventListener('resize', measure);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('resize', measure);
    };
  }, [open]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [c?.messages.length, c?.pending]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (!drawerRef.current?.contains(document.activeElement)) return;
      if (document.querySelector('[data-confirm-dialog]')) return;
      c?.setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, c]);

  if (!open || !c || typeof document === 'undefined') return null;
  const pageLabel = EVENT_SECTIONS.find((s) => s.key === c.page)?.label ?? null;

  const canSend = !c.pending && !tray.reading && (!!text.trim() || tray.hasUsable);
  const submit = async () => {
    if (!canSend) return;
    const t = text;
    const attachments = tray.payload;
    const sheets = analysisSheetsOf(tray.items);
    const blanked = blankedIdsOf(tray.items);
    setText('');
    tray.clear();
    await c.send(t, attachments, sheets, blanked);
  };

  return createPortal(
    <aside
      id="copilot-drawer"
      ref={drawerRef}
      role="dialog"
      aria-modal="false"
      aria-label="Copilot"
      style={offset ? { right: offset } : undefined}
      className="fixed inset-y-0 right-0 z-50 w-full sm:w-[420px] flex flex-col bg-surface-container-lowest border-l border-outline-variant shadow-elev-3"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragging(false);
        tray.addFiles(Array.from(e.dataTransfer.files));
      }}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-ui-lg border-2 border-dashed border-primary bg-primary/5 text-sm font-medium text-primary">
          Drop to attach (up to 3 files)
        </div>
      )}
      <header className="flex items-center gap-2 px-4 h-row border-b border-outline-variant">
        <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
          auto_awesome
        </span>
        <h2 className="text-sm font-semibold text-on-surface">Copilot</h2>
        <StatusBadge.Info icon="science">Preview</StatusBadge.Info>
        <span className="ml-auto flex items-center gap-1">
          {c.messages.length > 0 && (
            <button type="button" onClick={c.clear} className="h-control px-2 rounded-ui-sm text-xs text-on-surface-variant hover:bg-surface-container-low">
              New chat
            </button>
          )}
          <button type="button" onClick={() => c.setOpen(false)} aria-label="Close Copilot" className="h-control aspect-square inline-flex items-center justify-center rounded-ui-sm text-on-surface-variant hover:bg-surface-container-low">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </span>
      </header>

      <div className="px-4 py-2 border-b border-outline-variant flex flex-wrap gap-1.5 text-xs" aria-label="What Copilot can see">
        <span className="inline-flex items-center gap-1 rounded-full bg-surface-container-low px-2 py-0.5 text-on-surface-variant">
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            event
          </span>
          {eventName ?? 'This event'}
        </span>
        {pageLabel && (
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-container-low px-2 py-0.5 text-on-surface-variant">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              description
            </span>
            {pageLabel}
          </span>
        )}
      </div>

      <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-4 py-3 space-y-3" aria-live="polite" aria-busy={c.pending}>
        {c.messages.length === 0 && (
          <div className="text-sm text-on-surface-variant space-y-3">
            <p>Ask about this event, or ask for a draft. Copilot reads the event as you. It can propose changes to speakers, FAQs and the event’s details; nothing is saved until you approve.</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => void c.send(s)} className="rounded-full border border-outline-variant px-3 py-1 text-xs text-on-surface hover:border-primary/40 hover:bg-primary/5">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {c.messages.map((m, i) =>
          m.role === 'user' ? (
            <p key={i} className="ml-8 rounded-ui-md bg-primary/10 text-on-surface text-sm px-3 py-2 whitespace-pre-wrap break-words">
              {m.content}
              {!!m.attachments?.length && (
                <span className="mt-1 flex flex-wrap gap-1">
                  {m.attachments.map((a, j) => (
                    <span key={j} className="inline-flex items-center gap-1 rounded-ui-sm bg-surface-container-lowest/70 px-1.5 py-0.5 text-[11px] text-on-surface-variant">
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        {a.type === 'sheet' ? 'table_chart' : a.type === 'refused' ? 'block' : 'description'}
                      </span>
                      {a.name}
                      {a.type === 'refused' && <span className="sr-only"> (not shared)</span>}
                    </span>
                  ))}
                </span>
              )}
            </p>
          ) : (
            <div key={i} className="mr-4 space-y-2">
              {m.isDraft ? (
                <div className="rounded-ui-md border border-outline-variant">
                  <div className="flex items-center justify-between px-3 py-1.5 border-b border-outline-variant">
                    <StatusBadge.Neutral icon="edit_note">Draft, not saved</StatusBadge.Neutral>
                    <button
                      type="button"
                      className="h-8 px-2 rounded-ui-sm text-xs font-medium text-primary hover:bg-primary/5"
                      onClick={() => navigator.clipboard.writeText(m.content).then(() => toast.success('Copied'), () => toast.error('Couldn’t copy'))}
                    >
                      Copy
                    </button>
                  </div>
                  <p className="px-3 py-2 text-sm text-on-surface whitespace-pre-wrap break-words">{m.content}</p>
                </div>
              ) : (
                <p className="text-sm text-on-surface whitespace-pre-wrap break-words">{m.content}</p>
              )}
              {m.sort && (
                <SortCard
                  eventId={eventId}
                  sort={m.sort}
                  keyPrefix={`m${i}`}
                  sheets={c.analysisSheets()}
                  sheetsInTurn={(c.messages[i - 1]?.attachments ?? []).flatMap((a) => (a.type === 'sheet' ? [a.name] : []))}
                  proposals={m.proposals ?? []}
                  proposalStatus={c.proposalStatus}
                  done={c.sortDone}
                  findings={(c.messages[i - 1]?.attachments ?? []).reduce((n, a) => n + (a.type === 'refused' ? 0 : a.findings.length), 0)}
                />
              )}
              {m.proposals?.map((p) => (
                <ProposalCard key={p.id} eventId={eventId} initial={p} onStatus={c.reportProposal} />
              ))}
              {m.analysis && <AnalysisAnswer eventId={eventId} analysis={m.analysis} sheets={c.analysisSheets()} />}
              {!!m.links?.length && (
                <div className="flex flex-wrap gap-1.5">
                  {m.links.map((l) => (
                    <Link key={l.href} href={l.href} className="inline-flex items-center gap-1 h-8 px-2.5 rounded-ui-md border border-outline-variant text-xs font-medium text-primary hover:bg-primary/5">
                      {l.label}
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        arrow_forward
                      </span>
                    </Link>
                  ))}
                </div>
              )}
              {!!m.tools?.length && (
                <p className="text-[11px] text-on-surface-variant">Checked: {[...new Set(m.tools.map(toolLabel))].join(', ')}</p>
              )}
            </div>
          )
        )}
        {c.pending && (
          <p className="text-sm text-on-surface-variant inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-primary motion-safe:animate-pulse" aria-hidden="true" />
            Checking the event…
          </p>
        )}
        {c.failed && (
          <div role="alert" className="rounded-ui-md border border-status-warning-border bg-status-warning-bg text-status-warning-fg text-sm p-3">
            {c.failed === 'limit'
              ? 'This organisation has reached its Copilot limit for this month. A Stawi admin can raise it.'
              : c.failed === 'user_limit'
                ? userLimitMessage(c.retryAfterMinutes)
                : c.failed === 'busy'
                ? 'Copilot is busy. Try again in a few seconds.'
                : 'Copilot is unavailable right now; everything else works.'}
            {c.failed !== 'limit' && c.failed !== 'user_limit' && (
              <button type="button" onClick={() => void c.retry()} className="ml-2 font-medium underline">
                Try again
              </button>
            )}
          </div>
        )}
      </div>

      <form
        className="border-t border-outline-variant p-3 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <AttachmentChips tray={tray} />
        <label htmlFor="copilot-input" className="sr-only">
          Ask Copilot
        </label>
        <textarea
          id="copilot-input"
          ref={inputRef}
          rows={2}
          value={text}
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            // A long paste becomes an attachment (read and checked like a file).
            const pasted = e.clipboardData.getData('text/plain');
            if (pasted && pasteIsAttachment(pasted)) {
              e.preventDefault();
              tray.addPaste(pasted);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder="Ask about this event…"
          className="input resize-none text-sm"
          data-ignore-dirty
        />
        {tray.hasDocument && (
          <p className="text-[11px] text-on-surface-variant inline-flex items-start gap-1">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              info
            </span>
            The text of attached documents is sent to the AI provider. Spreadsheet rows never are.
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Attach file"
            title="Attach a CSV, Excel, PDF, Word or text file (up to 3)"
            className="h-control aspect-square inline-flex items-center justify-center rounded-ui-sm text-on-surface-variant hover:bg-surface-container-low flex-shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              attach_file
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept={ATTACH_ACCEPT}
            className="hidden"
            onChange={(e) => {
              tray.addFiles(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
          <p className="flex-1 text-[11px] text-on-surface-variant">Preview on test data. Answers can be wrong; check before relying on them.</p>
          <button type="submit" className="btn-primary" disabled={!canSend}>
            Ask
          </button>
        </div>
      </form>
    </aside>,
    document.body
  );
}
