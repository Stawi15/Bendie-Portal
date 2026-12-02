'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import toast from 'react-hot-toast';

/*
 * Feature 044 — shared parts of the Studio 2.0 Planner tables (Participants, Vendors,
 * Checklist): the open record in the address, the stage tick, inline notes. Each keeps
 * today's behaviour; the page still owns loading and saving.
 */

/** Stops a click or key inside a cell from also opening the row. */
export function CellControls({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={className} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      {children}
    </span>
  );
}

/**
 * The open record lives in the address (`?<param>=<id>`): a refresh or a shared link
 * reopens it, closing clears it, an unknown id says so and is cleared. Uses the browser's
 * history API (Next 15 keeps its router in step): instant, with no server round trip.
 * Opening is a page state update, so syncing waits until the restored record is open.
 */
export function useRecordAddress<T>({
  param,
  items,
  getId,
  selectedId,
  canOpen,
  onOpen,
  notFoundMessage,
}: {
  param: string;
  items: T[];
  getId: (item: T) => string;
  selectedId: string | null;
  canOpen: boolean;
  onOpen: (item: T) => void;
  notFoundMessage: string;
}) {
  const pathname = usePathname();
  const restored = useRef(false);
  const restoring = useRef<string | null>(null);
  const setAddress = (next: URLSearchParams) => {
    const qs = next.toString();
    window.history.replaceState(window.history.state, '', qs ? `${pathname}?${qs}` : pathname);
  };

  useEffect(() => {
    if (restored.current || items.length === 0) return;
    restored.current = true;
    const id = new URLSearchParams(window.location.search).get(param);
    if (!id || !canOpen) return;
    const item = items.find((x) => getId(x) === id);
    if (item) {
      restoring.current = id;
      return onOpen(item);
    }
    toast.error(notFoundMessage);
    const next = new URLSearchParams(window.location.search);
    next.delete(param);
    setAddress(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restore once, on the first loaded list
  }, [items]);

  useEffect(() => {
    if (!restored.current) return;
    if (restoring.current) {
      if (selectedId !== restoring.current) return;
      restoring.current = null;
    }
    const current = new URLSearchParams(window.location.search).get(param);
    if (current === selectedId) return;
    const next = new URLSearchParams(window.location.search);
    if (selectedId) next.set(param, selectedId);
    else next.delete(param);
    setAddress(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follow the open record only
  }, [selectedId]);
}

function formatDateTime(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/**
 * A stage tick (Packed, Loaded, On-site, Sourced): today's StageCell, with an accessible
 * name per item and stage, and the honest "when · who" line (never invented).
 */
export function StageToggle({
  label,
  itemName,
  isSet,
  at,
  byName,
  disabled,
  onChange,
}: {
  label: string;
  itemName: string;
  isSet: boolean;
  at: string | null;
  byName: string | null;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  const when = formatDateTime(at);
  return (
    <CellControls className="flex flex-col gap-0.5">
      <label className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant cursor-pointer">
        <input
          type="checkbox"
          className="w-4 h-4 accent-primary rounded"
          checked={isSet}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          aria-label={`${label}: ${itemName}`}
        />
        <span aria-hidden="true">{isSet ? 'Yes' : 'No'}</span>
      </label>
      {isSet && when && (
        <span className="text-[10px] text-on-surface-variant/80">
          {when}
          {byName ? ` · ${byName}` : ''}
        </span>
      )}
    </CellControls>
  );
}

/** Inline notes, as today: managers edit in place with Save / Cancel; others read. */
export function NotesCell({
  itemName,
  notes,
  canManage,
  busy,
  onSave,
}: {
  itemName: string;
  notes: string | null;
  canManage: boolean;
  busy: boolean;
  onSave: (notes: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? notes ?? '';
  const dirty = draft !== null && draft !== (notes ?? '');
  if (!canManage) return <span className="block text-on-surface-variant truncate">{notes || '—'}</span>;
  return (
    <CellControls className="flex flex-col gap-1.5 min-w-[160px]">
      <textarea
        className="input !py-1 text-xs"
        rows={2}
        value={value}
        disabled={busy}
        onChange={(e) => setDraft(e.target.value)}
        aria-label={`Notes: ${itemName}`}
      />
      {dirty && (
        <span className="flex gap-1.5">
          <button
            type="button"
            className="btn-primary text-xs py-1"
            disabled={busy}
            onClick={async () => {
              if (await onSave(value)) setDraft(null);
            }}
          >
            Save
          </button>
          <button type="button" className="btn-secondary text-xs py-1" disabled={busy} onClick={() => setDraft(null)}>
            Cancel
          </button>
        </span>
      )}
    </CellControls>
  );
}

export type StageFilter<K extends string> = { value: 'all' | K; label: string };

/** The 037 view switch, used for stage filters. */
export function FilterTabs<V extends string>({ label, options, value, onChange }: { label: string; options: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex flex-wrap gap-1 p-1 rounded-ui-lg bg-surface-container-low">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-control px-3 rounded-ui-md text-sm font-medium ${value === o.value ? 'bg-surface-container-lowest text-primary shadow-elev-1' : 'text-on-surface-variant hover:text-on-surface'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
