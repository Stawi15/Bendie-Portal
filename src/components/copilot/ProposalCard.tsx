'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { StatusBadge } from '@/components/data/StatusBadge';
import { FIELD_LABELS, type ProposalView } from '@/lib/ai/proposals';
import { RECORDS_CHANGED } from '@/lib/ai/useRecordsChanged';

/*
 * Feature 059 (Phase 9a) — a Copilot proposal in the drawer: each record with "current →
 * proposed" per field, ticks, Edit, Approve and Reject; after approval "Saved" with Undo (24 h).
 * Nothing changes until Approve. Status is said in words and an icon, never colour alone.
 */


const STATUS: Record<ProposalView['status'], { badge: keyof typeof StatusBadge; text: string; icon: string }> = {
  pending: { badge: 'Info', text: 'Waiting for you', icon: 'pending' },
  applied: { badge: 'Done', text: 'Saved', icon: 'check_circle' },
  rejected: { badge: 'Neutral', text: 'Rejected', icon: 'block' },
  stale: { badge: 'Warning', text: 'Out of date', icon: 'history' },
  failed: { badge: 'Blocking', text: 'Not saved', icon: 'error' },
  undone: { badge: 'Neutral', text: 'Undone', icon: 'undo' },
};

function Clip({ text, muted }: { text: string; muted?: boolean }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 180;
  return (
    <span className={muted ? 'text-on-surface-variant' : 'text-on-surface'}>
      {text ? (long && !open ? `${text.slice(0, 180)}…` : text) : <em className="text-on-surface-variant">empty</em>}
      {long && (
        <button type="button" className="ml-1 text-primary font-medium" onClick={() => setOpen((v) => !v)}>
          {open ? 'Less' : 'More'}
        </button>
      )}
    </span>
  );
}

/** 067c: `onStatus` tells the "Where this goes" card when this proposal is decided (its group is then done). */
export function ProposalCard({ eventId, initial, onStatus }: { eventId: string; initial: ProposalView; onStatus?: (id: string, status: ProposalView['status']) => void }) {
  const [p, setP] = useState(initial);
  useEffect(() => {
    if (p.status !== initial.status) onStatus?.(p.id, p.status);
  }, [p.id, p.status, initial.status, onStatus]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initial.items.map((i) => i.id)));
  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState<Record<string, Record<string, string>>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const labels = FIELD_LABELS[p.kind];
  const status = STATUS[p.status];
  const Badge = StatusBadge[status.badge];

  const act = async (action: 'apply' | 'reject' | 'undo') => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/events/${eventId}/copilot/proposals/${p.id}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(action === 'apply' ? { action, selected: [...selected], edits } : { action }),
      });
      const json = (await res.json().catch(() => null)) as { proposal?: ProposalView; message?: string; kept?: string[] } | null;
      if (json?.proposal) setP(json.proposal);
      if (!res.ok) {
        setMessage(json?.message ?? 'That didn’t work. Try again.');
        return;
      }
      if (action !== 'reject') {
        window.dispatchEvent(new CustomEvent(RECORDS_CHANGED, { detail: { kind: p.kind } }));
        toast.success(action === 'apply' ? 'Saved' : 'Undone');
      }
      if (action === 'undo' && json?.kept?.length) setMessage(`Left as they are because they changed since: ${json.kept.join(', ')}.`);
      setEditing(false);
    } catch {
      setMessage('That didn’t work. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const pending = p.status === 'pending';
  return (
    <section id={`proposal-${p.id}`} tabIndex={-1} aria-label={`Proposal: ${p.summary}`} className="rounded-ui-md border border-outline-variant bg-surface-container-lowest">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-outline-variant">
        <p className="text-sm font-medium text-on-surface">{p.summary}</p>
        <Badge icon={status.icon}>{status.text}</Badge>
      </div>
      <ul className="divide-y divide-outline-variant/60">
        {p.items.map((item) => (
          <li key={item.id} className="px-3 py-2 text-xs space-y-1.5">
            <label className="flex items-center gap-2 font-medium text-on-surface">
              {pending && (
                <input
                  type="checkbox"
                  className="accent-primary"
                  checked={selected.has(item.id)}
                  disabled={busy}
                  onChange={(e) =>
                    setSelected((s) => {
                      const n = new Set(s);
                      if (e.target.checked) n.add(item.id);
                      else n.delete(item.id);
                      return n;
                    })
                  }
                  aria-label={`Include ${item.label}`}
                />
              )}
              {item.label}
            </label>
            {Object.entries(item.after).map(([field, after]) => (
              <div key={field} className="pl-6 space-y-0.5">
                <p className="font-medium text-on-surface-variant">{labels[field]?.label ?? field}</p>
                {item.recordId && (
                  <p>
                    <span className="sr-only">Current: </span>
                    <Clip text={item.before[field] ?? ''} muted />
                  </p>
                )}
                {editing && pending ? (
                  <textarea
                    className="input text-xs min-h-[64px]"
                    aria-label={`${labels[field]?.label ?? field} for ${item.label}`}
                    value={edits[item.id]?.[field] ?? after}
                    maxLength={labels[field]?.max}
                    onChange={(e) => setEdits((x) => ({ ...x, [item.id]: { ...(x[item.id] ?? {}), [field]: e.target.value } }))}
                  />
                ) : (
                  <p className="flex items-start gap-1">
                    {item.recordId && (
                      <span className="material-symbols-outlined text-[14px] text-primary mt-px" aria-hidden="true">
                        arrow_forward
                      </span>
                    )}
                    <span className="sr-only">{item.recordId ? 'Proposed: ' : ''}</span>
                    <Clip text={edits[item.id]?.[field] ?? after} />
                  </p>
                )}
              </div>
            ))}
          </li>
        ))}
      </ul>
      {!!p.skipped?.length && pending && (
        <ul className="px-3 py-2 border-t border-outline-variant text-[11px] text-on-surface-variant list-disc pl-6 space-y-0.5">
          {p.skipped.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
      {message && (
        <p role="alert" className="mx-3 mb-2 rounded-ui-sm border border-status-warning-border bg-status-warning-bg text-status-warning-fg text-xs p-2">
          {message}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-t border-outline-variant">
        {pending ? (
          <>
            <button type="button" className="btn-primary text-xs py-1.5" disabled={busy || selected.size === 0} onClick={() => void act('apply')}>
              {busy ? 'Saving…' : `Approve${p.items.length > 1 ? ` ${selected.size}` : ''}`}
            </button>
            <button type="button" className="btn-secondary text-xs py-1.5" disabled={busy} onClick={() => setEditing((v) => !v)} aria-pressed={editing}>
              {editing ? 'Done editing' : 'Edit'}
            </button>
            <button type="button" className="btn-secondary text-xs py-1.5" disabled={busy} onClick={() => void act('reject')}>
              Reject
            </button>
            <span className="text-[11px] text-on-surface-variant">Nothing is saved until you approve.</span>
          </>
        ) : p.status === 'applied' ? (
          <>
            <span className="text-xs text-on-surface">Saved as you, so it appears in the event’s activity.</span>
            {p.canUndo && (
              <button type="button" className="btn-secondary text-xs py-1.5" disabled={busy} onClick={() => void act('undo')}>
                Undo
              </button>
            )}
          </>
        ) : p.status === 'stale' ? (
          <span className="text-xs text-on-surface-variant">Something changed after this was proposed. Ask again for a fresh proposal.</span>
        ) : null}
      </div>
    </section>
  );
}
