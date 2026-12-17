'use client';

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useTours } from '@/components/tour/TourProvider';
import { useNavigationGuard } from '@/components/form/DirtyGuard';
import { useSheetBehaviour } from '@/components/shell/RightPanel';
import { trapTab } from '@/components/shell/focusTrap';
import { supabase } from '@/lib/supabaseClient';
import { v2ActiveKey, v2Sections } from '@/lib/eventAreas';
import type { HeaderModel } from '@/components/header/useHeaderModel';
import {
  eventActions,
  eventDestinations,
  norm,
  ORG_DESTINATIONS,
  PLATFORM_DESTINATIONS,
  tourItems,
  pushRecent,
  rankItems,
  recentItems,
  recentKey,
  SHORTCUTS,
  SHORTCUTS_ITEM,
  unavailableNotes,
  type EventSource,
  type PaletteItem,
  type RecentEntry,
} from '@/lib/palette/items';

/*
 * Feature 048d — the ⌘K / Ctrl K command palette (doc 18), replacing "Search experiences…"
 * in Studio 2.0. Deterministic, no model: Recent, Go to (organisation pages + this event's
 * pages exactly as the sidebar lists them), Actions, Events, Records (this event's speakers,
 * sessions and attendees, read as the signed-in person) and Keyboard shortcuts. A page that
 * isn't available here is explained, not silently missing. Every navigation goes through the
 * unsaved-changes guard.
 */

type Ctx = { open: () => void; setEventSource: (s: EventSource | null) => void };
const PaletteContext = createContext<Ctx | null>(null);
export const usePalette = () => useContext(PaletteContext);

/** EventWorkspaceV2 registers the open event, so the palette can list its pages and records. */
export function usePaletteEventSource(src: EventSource | null) {
  const ctx = usePalette();
  const key = src ? `${src.eventId}|${src.eventName}|${src.sections.map((s) => s.key).join(',')}|${src.products.join(',')}` : '';
  const latest = useRef(src);
  latest.current = src;
  useEffect(() => {
    if (!ctx) return;
    ctx.setEventSource(latest.current);
    return () => ctx.setEventSource(null);
  }, [ctx, key]);
}

export function PaletteProvider({ m, children }: { m: HeaderModel; children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [eventSource, setEventSource] = useState<EventSource | null>(null);
  const { user } = useAuth();
  const pathname = usePathname();
  const [recent, setRecent] = useState<RecentEntry[]>([]);
  const rKey = user?.id ? recentKey(user.id) : null;

  useEffect(() => {
    if (!rKey) return;
    try {
      setRecent(JSON.parse(window.localStorage.getItem(rKey) ?? '[]') as RecentEntry[]);
    } catch {
      setRecent([]);
    }
  }, [rKey]);
  const remember = useCallback(
    (entry: RecentEntry) =>
      setRecent((prev) => {
        const next = pushRecent(prev, entry);
        if (rKey) {
          try {
            window.localStorage.setItem(rKey, JSON.stringify(next));
          } catch {
            /* this visit only */
          }
        }
        return next;
      }),
    [rKey]
  );

  // Recent pages: each organisation page or event page you land on.
  useEffect(() => {
    const path = pathname.replace(/\/+$/, '');
    const org = [...ORG_DESTINATIONS, ...PLATFORM_DESTINATIONS].find((d) => d.href === path);
    if (org) return remember({ href: org.href!, label: org.label, hint: org.hint, icon: org.icon });
    const m2 = path.match(/^\/portal\/events\/([^/]+)\/([^/]+)$/);
    if (m2 && eventSource && eventSource.eventId === m2[1]) {
      const key = v2ActiveKey(m2[2]);
      const section = v2Sections(eventSource.sections).find((s) => s.key === key);
      if (section) remember({ href: path, label: section.label, hint: eventSource.eventName, icon: section.icon });
    }
  }, [pathname, eventSource, remember]);

  // ⌘K / Ctrl K anywhere (doc 18); doesn't override other modifiers.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((v) => !v);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const ctx = useMemo<Ctx>(() => ({ open: () => setIsOpen(true), setEventSource }), []);
  return (
    <PaletteContext.Provider value={ctx}>
      {children}
      {isOpen && <CommandPalette m={m} eventSource={eventSource} recent={recent} remember={remember} onClose={() => setIsOpen(false)} />}
    </PaletteContext.Provider>
  );
}

/** The header's trigger (replaces the search box in Studio 2.0). */
export function PaletteTrigger() {
  const ctx = usePalette();
  const [mac, setMac] = useState(true);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)), []);
  return (
    <>
      <button
        type="button"
        onClick={() => ctx?.open()}
        aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}
        className="hidden md:flex items-center gap-2 w-56 lg:w-72 h-10 px-3 rounded-ui-md border border-outline-variant bg-surface-container-low text-sm text-on-surface-variant hover:bg-surface-container"
      >
        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
          search
        </span>
        <span className="flex-1 text-left truncate">Search or jump to…</span>
        <kbd className="text-[11px] font-sans px-1.5 py-0.5 rounded-ui-sm border border-outline-variant bg-surface-container-lowest">{mac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      <button
        type="button"
        onClick={() => ctx?.open()}
        aria-label="Search or jump to"
        className="md:hidden w-10 h-10 flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low rounded-full"
      >
        <span className="material-symbols-outlined" aria-hidden="true">
          search
        </span>
      </button>
    </>
  );
}

/** ilike pattern from what was typed: wildcards and PostgREST separators removed. */
const likePattern = (q: string) => `%${q.replace(/[%_,()*\\]/g, ' ').trim()}%`;

function useRecordSearch(src: EventSource | null, query: string) {
  const [state, setState] = useState<{ q: string; items: PaletteItem[]; status: 'idle' | 'loading' | 'error' }>({ q: '', items: [], status: 'idle' });
  useEffect(() => {
    const q = query.trim();
    if (!src || q.length < 2) {
      setState({ q, items: [], status: 'idle' });
      return;
    }
    let cancelled = false;
    setState((s) => ({ ...s, status: 'loading' }));
    const t = window.setTimeout(async () => {
      const has = (k: string) => src.sections.some((s) => s.key === k);
      const base = `/portal/events/${src.eventId}`;
      const pattern = likePattern(q);
      try {
        const [spk, ses, mem] = await Promise.all([
          has('facilitators') ? supabase.from('facilitators').select('id,full_name').eq('event_id', src.eventId).ilike('full_name', pattern).limit(5) : null,
          has('agenda') ? supabase.from('agenda_sessions').select('id,title,starts_at').eq('event_id', src.eventId).ilike('title', pattern).order('starts_at').limit(5) : null,
          has('members')
            ? supabase.from('event_members').select('user_id,role,profiles!event_members_user_id_fkey!inner(full_name)').eq('event_id', src.eventId).ilike('profiles.full_name', pattern).limit(5)
            : null,
        ]);
        if (cancelled) return;
        if (spk?.error || ses?.error || mem?.error) throw spk?.error ?? ses?.error ?? mem?.error;
        const items: PaletteItem[] = [
          ...((spk?.data ?? []) as { id: string; full_name: string | null }[]).map((r) => ({ id: `rec:speaker:${r.id}`, group: 'Records' as const, label: r.full_name ?? 'Unnamed speaker', hint: 'Speaker', icon: 'record_voice_over', href: `${base}/facilitators?speaker=${r.id}` })),
          ...((ses?.data ?? []) as { id: string; title: string; starts_at: string }[]).map((r) => ({
            id: `rec:session:${r.id}`,
            group: 'Records' as const,
            label: r.title,
            hint: `Session · ${new Date(r.starts_at).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`,
            icon: 'event_note',
            href: `${base}/agenda?session=${r.id}`,
          })),
          ...((mem?.data ?? []) as unknown as { user_id: string; role: string; profiles: { full_name: string | null } | null }[]).map((r) => ({
            id: `rec:member:${r.user_id}`,
            group: 'Records' as const,
            label: r.profiles?.full_name ?? 'Unnamed attendee',
            hint: `Attendee · ${r.role}`,
            icon: 'badge',
            href: `${base}/members?member=${r.user_id}`,
          })),
        ];
        setState({ q, items, status: 'idle' });
      } catch (err) {
        if (cancelled) return;
        console.error('Command palette: record search failed', err);
        setState({ q, items: [], status: 'error' });
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [src, query]);
  return state;
}

function CommandPalette({ m, eventSource, recent, remember, onClose }: { m: HeaderModel; eventSource: EventSource | null; recent: RecentEntry[]; remember: (e: RecentEntry) => void; onClose: () => void }) {
  const router = useRouter();
  const guard = useNavigationGuard();
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [showShortcuts, setShowShortcuts] = useState(false);
  useSheetBehaviour(true, ref, onClose);
  const records = useRecordSearch(eventSource, query);

  const tours = useTours();
  const base = useMemo<PaletteItem[]>(() => {
    const events: PaletteItem[] = m.events.map((e) => ({ id: `event-go:${e.id}`, group: 'Events', label: e.name, hint: e.location ?? undefined, icon: 'event', action: 'go-event', eventId: e.id }));
    // Feature 072: Activity only for org admins and platform admins; Library only for org admins and event organisers.
    const hideOrgOnly = (it: PaletteItem) => (m.showActivity || it.href !== '/portal/activity-log') && (m.showLibrary || it.href !== '/portal/assets');
    return [
      ...(query.trim() ? [] : recentItems(recent).filter(hideOrgOnly)),
      ...(eventSource ? eventDestinations(eventSource) : []),
      ...ORG_DESTINATIONS.filter(hideOrgOnly),
      ...(m.isGlobalAdmin ? PLATFORM_DESTINATIONS : []),
      ...(eventSource ? eventActions(eventSource) : []),
      ...(m.canCreateEvent ? [{ id: 'action:new-event', group: 'Actions' as const, label: 'New event', icon: 'add', action: 'create-event' as const }] : []),
      ...events,
      ...(tours ? tourItems(tours.available) : []),
      SHORTCUTS_ITEM,
    ];
  }, [m.events, m.canCreateEvent, m.isGlobalAdmin, m.showActivity, m.showLibrary, eventSource, recent, query, tours]);

  const items = useMemo(() => {
    const ranked = rankItems(base, query);
    const notes = eventSource ? unavailableNotes(eventSource, query) : [];
    const goEnd = ranked.map((i) => i.group === 'Go to' || i.group === 'Recent').lastIndexOf(true);
    const withNotes = [...ranked.slice(0, goEnd + 1), ...notes, ...ranked.slice(goEnd + 1)];
    // Records are already matched by the server; keep them after the rest.
    const helpAt = withNotes.findIndex((i) => i.group === 'Help');
    const recs = records.q === query.trim() ? records.items : [];
    return helpAt < 0 ? [...withNotes, ...recs] : [...withNotes.slice(0, helpAt), ...recs, ...withNotes.slice(helpAt)];
  }, [base, query, eventSource, records]);

  const selectable = items.map((it, i) => (it.note ? -1 : i)).filter((i) => i >= 0);
  // -1 = nothing to choose (e.g. only explanations): no highlight, Enter does nothing.
  useEffect(() => setActive(selectable[0] ?? -1), [query, selectable.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = async (it: PaletteItem) => {
    if (it.note) return;
    if (it.action === 'shortcuts') return setShowShortcuts(true);
    if (it.action === 'tour' && it.tourId) {
      onClose();
      return tours?.start(it.tourId);
    }
    if (it.action === 'create-event') {
      onClose();
      return m.openCreateEvent();
    }
    if (!(await guard.confirmLeave())) return;
    onClose();
    if (it.action === 'go-event' && it.eventId) {
      remember({ href: `/portal/events/${it.eventId}/dashboard`, label: it.label, hint: 'Event', icon: 'event' });
      return router.push(`/portal/events/${it.eventId}/dashboard`);
    }
    if (it.href) {
      if (it.group === 'Records') remember({ href: it.href, label: it.label, hint: it.hint, icon: it.icon });
      router.push(it.href);
    }
  };

  const move = (dir: 1 | -1) => {
    if (selectable.length === 0) return;
    const at = selectable.indexOf(active);
    const next = selectable[(at + dir + selectable.length) % selectable.length];
    setActive(next);
    document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
  };

  const q = norm(query);
  let lastGroup = '';
  return (
    <div className="fixed inset-0 z-[55]" role="presentation">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="Search or jump to"
        onKeyDown={(e) => trapTab(e, ref.current)}
        className="absolute left-1/2 top-[10vh] -translate-x-1/2 w-[calc(100%-32px)] max-w-xl flex flex-col max-h-[70vh] bg-surface-container-lowest rounded-ui-lg shadow-elev-3 border border-outline-variant overflow-hidden"
      >
        <div className="flex items-center gap-2 px-3 border-b border-outline-variant">
          <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">
            search
          </span>
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 && items[active] && !items[active].note && !showShortcuts ? `${listId}-${active}` : undefined}
            aria-label="Search pages, events, people and sessions"
            placeholder={eventSource ? `Search ${eventSource.eventName}, events and pages…` : 'Search pages and events…'}
            className="flex-1 h-12 bg-transparent outline-none text-sm text-on-surface placeholder:text-on-surface-variant"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowShortcuts(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                move(1);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                move(-1);
              } else if (e.key === 'Enter' && active >= 0 && items[active]) {
                e.preventDefault();
                void choose(items[active]);
              }
            }}
          />
          <kbd className="text-[11px] px-1.5 py-0.5 rounded-ui-sm border border-outline-variant text-on-surface-variant">Esc</kbd>
        </div>

        {showShortcuts ? (
          <div className="p-4">
            <h2 className="text-sm font-semibold text-on-surface mb-2">Keyboard shortcuts</h2>
            <dl className="space-y-1.5">
              {SHORTCUTS.map((s) => (
                <div key={s.keys} className="flex items-center justify-between gap-3 text-sm">
                  <dt>
                    <kbd className="text-xs px-1.5 py-0.5 rounded-ui-sm border border-outline-variant bg-surface-container-low">{s.keys}</kbd>
                  </dt>
                  <dd className="text-on-surface-variant">{s.what}</dd>
                </div>
              ))}
            </dl>
            <button type="button" className="mt-3 text-sm font-medium text-primary hover:underline" onClick={() => setShowShortcuts(false)}>
              Back to results
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-1.5">
            <ul id={listId} role="listbox" aria-label="Results">
              {items.map((it, i) => {
                const heading = it.group !== lastGroup ? it.group : null;
                lastGroup = it.group;
                const isActive = i === active;
                return (
                  <li key={it.id} role="none">
                    {heading && (
                      <p role="presentation" className="px-2.5 pt-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
                        {heading}
                      </p>
                    )}
                    <div
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={isActive}
                      aria-disabled={it.note || undefined}
                      onMouseMove={() => !it.note && setActive(i)}
                      onClick={() => void choose(it)}
                      className={`flex items-center gap-3 px-2.5 py-2 rounded-ui-md ${it.note ? 'cursor-default' : 'cursor-pointer'} ${isActive && !it.note ? 'bg-primary/10' : ''}`}
                    >
                      <span className={`material-symbols-outlined text-[20px] flex-shrink-0 ${it.note ? 'text-status-info-fg' : isActive ? 'text-primary' : 'text-on-surface-variant'}`} aria-hidden="true">
                        {it.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm truncate ${it.note ? 'text-on-surface-variant' : 'text-on-surface'}`}>{it.label}</span>
                        {it.hint && <span className="block text-xs text-on-surface-variant truncate">{it.hint}</span>}
                      </span>
                      {isActive && !it.note && (
                        <span className="material-symbols-outlined text-[18px] text-on-surface-variant" aria-hidden="true">
                          keyboard_return
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {items.length === 0 && records.status !== 'loading' && <p className="px-3 py-6 text-center text-sm text-on-surface-variant">Nothing matches “{query.trim()}”.</p>}
            {records.status === 'loading' && q.length >= 2 && (
              <p className="px-3 py-2 text-xs text-on-surface-variant" role="status">
                Searching this event…
              </p>
            )}
            {records.status === 'error' && (
              <p className="px-3 py-2 text-xs text-on-surface-variant" role="status">
                Couldn’t search this event’s people and sessions.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
