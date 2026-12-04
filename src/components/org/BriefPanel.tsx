'use client';

import { useRef, useState } from 'react';
import { documentReadError } from '@/lib/ai/useDocumentImport';
import { getModule } from '@/lib/eventModules';
import type { BriefKind, DraftField, EventDraft } from '@/lib/ai/eventBrief';

/*
 * Feature 056 — "Start from a description or brief" at the top of Studio 2.0's New event sheet
 * (Copilot on). Copilot reads the text or file into a draft; the sheet fills its own fields and
 * shows a marker under each (BriefMarker). Nothing is created until the organiser presses
 * Create event.
 */

export type BriefResult = { draft: EventDraft; text: string; documentName: string; truncated: boolean };

export function BriefPanel({ organizationId, onRead }: { organizationId: string; onRead: (r: BriefResult) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<BriefResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const read = async () => {
    if (reading || (!file && !text.trim())) return;
    setReading(true);
    setError(null);
    const form = new FormData();
    if (file) form.set('file', file);
    else form.set('text', text);
    try {
      const res = await fetch(`/api/organizations/${organizationId}/ai-brief`, { method: 'POST', body: form });
      const json = (await res.json().catch(() => null)) as (BriefResult & { error?: string }) | null;
      if (!res.ok || !json || json.error) {
        setError(documentReadError(json?.error, 'event details'));
        return;
      }
      setDone(json);
      onRead(json);
    } catch {
      setError(documentReadError(undefined, 'event details'));
    } finally {
      setReading(false);
    }
  };

  const fields = done ? [done.draft.name, done.draft.startDate, done.draft.endDate, done.draft.location, done.draft.timeZone, done.draft.product] : [];
  const count = (s: DraftField<unknown>['status']) => fields.filter((f) => f.status === s).length;

  return (
    <section aria-labelledby="ces-brief-title" className="rounded-ui-lg border border-outline-variant bg-surface-container-low p-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="ces-brief"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">
            auto_awesome
          </span>
          <span id="ces-brief-title" className="text-sm font-medium text-on-surface">
            Start from a description or brief
          </span>
        </span>
        <span className={`material-symbols-outlined text-[20px] text-on-surface-variant transition-transform duration-motion-fast ${open ? 'rotate-180' : ''}`} aria-hidden="true">
          expand_more
        </span>
      </button>
      {open && (
        <div id="ces-brief" className="mt-3 space-y-2.5">
          <p className="text-xs text-on-surface-variant">
            Describe the event or add its brief (PDF, Word or text file). Copilot fills in what it finds below; you check everything before creating. The text is sent to the AI provider.
          </p>
          <textarea
            className="input h-24 resize-none text-sm"
            aria-label="Describe the event"
            placeholder="e.g. A two-day tourism leaders forum on 10–11 March 2027 at the Radisson Blu, Nairobi, with flights and hotels for 40 speakers…"
            value={text}
            disabled={reading || !!file}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
          />
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,.txt"
            aria-label="Or add the brief as a file"
            disabled={reading}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setError(null);
            }}
            className="block w-full text-xs text-on-surface-variant file:mr-2 file:py-1 file:px-2.5 file:rounded-ui-sm file:border-0 file:bg-primary/10 file:text-primary file:text-xs file:font-medium"
          />
          {error && (
            <p role="alert" className="rounded-ui-md border border-status-warning-border bg-status-warning-bg text-status-warning-fg text-xs p-2.5">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary text-xs py-1.5" onClick={() => void read()} disabled={reading || (!file && !text.trim())}>
              {done ? 'Read again' : 'Read'}
            </button>
            {reading && (
              <span className="text-xs text-on-surface-variant inline-flex items-center gap-1" role="status">
                <span className="material-symbols-outlined text-[16px] animate-spin" aria-hidden="true">
                  progress_activity
                </span>
                Copilot is reading… this can take up to a minute.
              </span>
            )}
          </div>
          {done && !reading && (
            <div className="text-xs text-on-surface space-y-1" role="status">
              <p>
                Filled from “{done.documentName}”: <span className="font-medium">{count('found')} found</span>, {count('suggested')} suggested, {count('needs_you')} for you to add. Check each field below.
              </p>
              {done.truncated && <p className="text-on-surface-variant">The brief is long, so only its first part was read.</p>}
              {done.draft.notes.length > 0 && <p className="text-on-surface-variant">Notes: {done.draft.notes.join('; ')}</p>}
              <BriefCounts counts={done.draft.counts} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}

const KIND_LABEL: Record<BriefKind, [string, string]> = {
  speakers: ['speaker', 'speakers'],
  sessions: ['session', 'sessions'],
  faqs: ['FAQ', 'FAQs'],
  sponsors: ['sponsor', 'sponsors'],
  attendees: ['attendee', 'attendees'],
};

export function countsText(counts: Record<BriefKind, number>): string {
  return (Object.keys(KIND_LABEL) as BriefKind[])
    .filter((k) => counts[k] > 0)
    .map((k) => `${counts[k]} ${KIND_LABEL[k][counts[k] === 1 ? 0 : 1]}`)
    .join(', ');
}

function BriefCounts({ counts }: { counts: Record<BriefKind, number> }) {
  const t = countsText(counts);
  if (!t) return null;
  return <p className="text-on-surface-variant">The brief also lists {t}. After creating, the event’s Overview shows how to add them.</p>;
}

/** The marker under a field the brief filled (or couldn't). Status is said in words and an icon, never colour alone. */
export function BriefMarker({ field, label }: { field: DraftField<string> | undefined; label?: string }) {
  if (!field) return null;
  const view =
    field.status === 'found'
      ? { icon: 'check_circle', cls: 'text-status-done-fg', text: `Found in the brief${field.quote ? `: “${field.quote}”` : ''}` }
      : field.status === 'suggested'
        ? { icon: 'lightbulb', cls: 'text-status-info-fg', text: `Suggested${field.reason ? `: ${field.reason}` : ''}. Check it.` }
        : { icon: 'help', cls: 'text-status-warning-fg', text: `Not in the brief${label ? `: add the ${label}` : ''}.` };
  return (
    <p className={`mt-1 text-xs inline-flex items-start gap-1 ${view.cls}`}>
      <span className="material-symbols-outlined text-[14px] mt-px" aria-hidden="true">
        {view.icon}
      </span>
      <span className="min-w-0 break-words">{view.text}</span>
    </p>
  );
}

/** Suggested modules with their reasons (only those of the chosen products are applied). */
export function BriefModules({ modules }: { modules: { key: string; reason: string }[] }) {
  if (!modules.length) return null;
  return (
    <ul className="mt-2 space-y-0.5 text-xs text-status-info-fg">
      {modules.map((m) => (
        <li key={m.key} className="inline-flex items-start gap-1 w-full">
          <span className="material-symbols-outlined text-[14px] mt-px" aria-hidden="true">
            lightbulb
          </span>
          <span>
            Suggested: {getModule(m.key)?.label ?? m.key}: {m.reason}
          </span>
        </li>
      ))}
    </ul>
  );
}
