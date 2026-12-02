'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useEvent } from '@/contexts/EventContext';
import { useAuth } from '@/contexts/AuthContext';
import { READ_ONLY_NOTE, canEditEventSettings } from '@/lib/setup/eventRights';
import { useConfirm } from '@/contexts/ConfirmContext';
import { useDirtyGuard } from '@/components/form/DirtyGuard';
import { DataTable } from '@/components/data/DataTable';
import { StatusBadge } from '@/components/data/StatusBadge';
import { useWorkspaceProducts } from '@/components/shell/WorkspaceProducts';
import { friendlyError } from '@/lib/userFacingError';
import { getSectionMeta } from '@/lib/eventSectionMeta';
import type { EventRow } from '@/lib/eventColumns';
import type { EventModule } from '@/lib/eventModules';
import type { ReadinessReport, RuleResult } from '@/lib/readiness/types';
import {
  APP_ONLY_ITEMS,
  EVENT_STATUSES,
  MODULES_PERMISSION_MESSAGE,
  appRule,
  buildVisibilityPatch,
  describeChanges,
  groupedModules,
  initialVisibility,
  isVisibilityDirty,
  statusInfo,
  type VisibilityEvent,
  type VisibilityState,
} from '@/lib/setup/modulesVisibility';

/*
 * Feature 038 — Modules & visibility (Studio 2.0). For each module: is it in Studio,
 * do attendees see it in the app, and how far along it is (readiness, 034). Changes
 * are collected, summarised in words, and saved together. The event status is
 * explained at the top. Hiding never deletes data.
 */

const COLUMNS = 'id, status, portal_setup_modules, disabled_menu_items, chat_enabled';
const ROW_GRID =
  'md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_auto] md:items-center gap-3';

export function ModulesVisibilityPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const { patchCurrentEvent } = useEvent();
  const confirm = useConfirm();
  const ws = useWorkspaceProducts();
  const products = useMemo(() => ws?.moduleProducts ?? [], [ws?.moduleProducts]);
  const productsKey = products.join(',');

  const [event, setEvent] = useState<VisibilityEvent | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [saved, setSaved] = useState<VisibilityState | null>(null);
  const [draft, setDraft] = useState<VisibilityState | null>(null);
  const [saving, setSaving] = useState(false);
  const [report, setReport] = useState<ReadinessReport | null>(null);
  const [reportState, setReportState] = useState<'loading' | 'ready' | 'error'>('loading');
  // Fix (038 review #2): show the page read-only to people the database won't let save.
  const { isGlobalAdmin, loading: authLoading } = useAuth();
  const [canEdit, setCanEdit] = useState<boolean | null>(null);
  useEffect(() => {
    if (!eventId || authLoading) return;
    let cancelled = false;
    void canEditEventSettings(supabase, eventId, isGlobalAdmin).then(
      (r) => !cancelled && setCanEdit(r)
    );
    return () => {
      cancelled = true;
    };
  }, [eventId, isGlobalAdmin, authLoading]);
  const readOnly = canEdit === false;

  const loadEvent = useCallback(
    async (signal?: AbortSignal) => {
      let q = supabase.from('events').select(COLUMNS).eq('id', eventId);
      if (signal) q = q.abortSignal(signal);
      const { data, error } = await q.single();
      if (signal?.aborted) return;
      if (error || !data) return setLoadState('error');
      setEvent(data as VisibilityEvent);
      setLoadState('ready');
    },
    [eventId]
  );
  const loadReadiness = useCallback(
    async (signal?: AbortSignal) => {
      setReportState('loading');
      try {
        const res = await fetch(`/api/events/${eventId}/readiness`, { signal, cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        setReport((await res.json()) as ReadinessReport);
        setReportState('ready');
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setReportState('error');
      }
    },
    [eventId]
  );
  useEffect(() => {
    if (!eventId) return;
    const c = new AbortController();
    void loadEvent(c.signal);
    void loadReadiness(c.signal);
    return () => c.abort();
  }, [eventId, loadEvent, loadReadiness]);

  // The starting point needs both the row and the event's products.
  useEffect(() => {
    if (!event || !ws?.checked) return;
    const s = initialVisibility(event, products);
    setSaved(s);
    setDraft(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- productsKey is the stable-by-value form of products
  }, [event, ws?.checked, productsKey]);

  const dirty = !!saved && !!draft && isVisibilityDirty(saved, draft);
  useDirtyGuard(dirty);
  const changes = useMemo(
    () => (event && saved && draft ? describeChanges(event, saved, draft, products) : []),
    [event, saved, draft, products]
  );

  const resultFor = useMemo(() => {
    const map = new Map<string, RuleResult>();
    // First applicable result per module (registry order: specific checks, then the content count).
    const applies = (r: RuleResult) => r.status === 'done' || r.status === 'issue';
    for (const r of report?.results ?? []) {
      const key = r.fix?.section;
      if (!key) continue;
      const had = map.get(key);
      if (!had || (!applies(had) && applies(r))) map.set(key, r);
    }
    return map;
  }, [report]);

  const update = (fn: (s: VisibilityState) => VisibilityState) => setDraft((d) => (d ? fn(d) : d));
  const toggleModule = (key: string, on: boolean) =>
    update((s) => ({
      ...s,
      modules: on ? [...s.modules, key] : s.modules.filter((k) => k !== key),
    }));
  const toggleApp = (menuKey: string, shown: boolean) =>
    update((s) => ({
      ...s,
      hiddenInApp: shown ? s.hiddenInApp.filter((k) => k !== menuKey) : [...s.hiddenInApp, menuKey],
    }));

  const save = async () => {
    if (!event || !saved || !draft) return;
    const patch = buildVisibilityPatch(event, saved, draft, products);
    if (Object.keys(patch).length === 0) return;
    if (patch.status) {
      const s = statusInfo(patch.status);
      const ok = await confirm({
        title: `Change the status to ${s.label}?`,
        message: `${s.meaning} Your other changes are saved at the same time.`,
        confirmLabel: `Change to ${s.label}`,
      });
      if (!ok) return;
    }
    setSaving(true);
    // `.select('id')`: an update the database refuses returns no error, just zero rows.
    const { data, error } = await supabase
      .from('events')
      .update(patch)
      .eq('id', eventId)
      .select('id');
    setSaving(false);
    if (error) return void toast.error(friendlyError(error));
    if (!data || data.length === 0) return void toast.error(MODULES_PERMISSION_MESSAGE);
    toast.success('Saved');
    // The sidebar and Overview update straight away; nothing refetches.
    patchCurrentEvent(eventId, patch as Partial<EventRow>);
    const nextEvent = { ...event, ...patch };
    setEvent(nextEvent);
    setSaved(draft);
    void loadReadiness();
  };

  if (loadState === 'error')
    return (
      <div>
        <Header />
        <DataTable.Error
          title="We couldn’t load this event’s modules."
          onRetry={() => {
            setLoadState('loading');
            void loadEvent();
          }}
        />
      </div>
    );
  if (loadState === 'loading' || !draft || !saved)
    return (
      <div>
        <Header />
        <DataTable.Loading />
      </div>
    );

  const savedModules = saved.modules;
  const statusCell = (m: EventModule) => {
    if (!m.alwaysIncluded && !savedModules.includes(m.key))
      return <StatusBadge.Neutral icon="visibility_off">Not in Studio</StatusBadge.Neutral>;
    if (reportState === 'loading')
      return (
        <span
          className="block h-5 w-20 rounded-full bg-surface-container-low animate-pulse"
          aria-label="Checking"
        />
      );
    const r = resultFor.get(m.key);
    if (!r || r.status === 'not_applicable' || r.status === 'not_available' || r.status === 'error')
      return <span className="text-xs text-on-surface-variant">—</span>;
    // Long details ("3 without a bio, 8 without a photo") are cut to the column, full text on hover.
    const text =
      r.status === 'done'
        ? (r.detail ?? 'Done')
        : (r.detail ?? (r.severity === 'blocking' ? r.title : 'Not started'));
    const body = <span className="truncate">{text}</span>;
    const props = { title: text, className: 'max-w-full' };
    if (r.status === 'done') return <StatusBadge.Done {...props}>{body}</StatusBadge.Done>;
    return r.severity === 'blocking' ? (
      <StatusBadge.Blocking {...props}>{body}</StatusBadge.Blocking>
    ) : (
      <StatusBadge.Neutral {...props}>{body}</StatusBadge.Neutral>
    );
  };
  const openHref = (key: string) => {
    const meta = getSectionMeta(key);
    return meta && ws ? ws.sectionHref(meta) : `/portal/events/${eventId}/${key}`;
  };
  const current = statusInfo(draft.status);

  return (
    <div className="pb-4">
      <Header />
      {readOnly && (
        <p
          className="mt-4 rounded-ui-md border border-status-info-border bg-status-info-bg px-3 py-2 text-sm text-status-info-fg flex items-start gap-2"
          role="status"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            lock
          </span>
          {READ_ONLY_NOTE}
        </p>
      )}
      <fieldset disabled={readOnly} className="min-w-0">
        <legend className="sr-only">Modules and visibility settings</legend>

        {/* US2 — who can see the event */}
        <section
          aria-labelledby="mv-status"
          className="mt-4 bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-4 sm:p-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-6">
            <div className="sm:w-56">
              <label id="mv-status" htmlFor="mv-status-select" className="label">
                Event status
              </label>
              <select
                id="mv-status-select"
                className="input"
                value={draft.status}
                onChange={(e) => update((s) => ({ ...s, status: e.target.value }))}
              >
                {EVENT_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-sm text-on-surface flex items-start gap-2 min-w-0">
              <span
                className="material-symbols-outlined text-[18px] text-on-surface-variant"
                aria-hidden="true"
              >
                {draft.status === 'draft'
                  ? 'lock'
                  : draft.status === 'archived'
                    ? 'inventory_2'
                    : 'visibility'}
              </span>
              <span>
                <span className="font-medium">{current.label}:</span> {current.meaning}
              </span>
            </p>
          </div>
        </section>

        <p className="mt-4 text-sm text-on-surface-variant flex items-start gap-2">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            info
          </span>
          <span>
            <span className="font-medium text-on-surface">In Studio</span> is what your team works
            on here. <span className="font-medium text-on-surface">In the app</span> is what
            attendees see. Turning something off never deletes it.
          </span>
        </p>

        {/* US1 — modules by category */}
        {groupedModules(products).map((g) => (
          <section
            key={g.category}
            aria-labelledby={`mv-${slug(g.category)}`}
            className="mt-4 bg-surface-container-lowest border border-outline-variant rounded-ui-lg"
          >
            <h2
              id={`mv-${slug(g.category)}`}
              className="px-4 pt-3 pb-2 text-sm font-semibold text-on-surface"
            >
              {g.category}
            </h2>
            <div
              className={`hidden ${ROW_GRID} px-4 pb-2 text-xs font-medium text-on-surface-variant border-b border-outline-variant`}
              aria-hidden="true"
            >
              <span>Module</span>
              <span>In Studio</span>
              <span>In the app</span>
              <span>Progress</span>
              <span className="w-14" />
            </div>
            <ul>
              {g.modules.map((m) => {
                const rule = appRule(m.key);
                const inStudio = m.alwaysIncluded || draft.modules.includes(m.key);
                return (
                  <li
                    key={m.key}
                    className={`${ROW_GRID} grid grid-cols-2 px-4 py-3 border-b border-outline-variant last:border-b-0`}
                  >
                    <div className="col-span-2 md:col-span-1 min-w-0">
                      <p className="text-sm font-medium text-on-surface">{m.label}</p>
                      <p className="text-xs text-on-surface-variant">{m.description}</p>
                    </div>
                    <div>
                      {m.alwaysIncluded ? (
                        <span
                          className="inline-flex items-center gap-1 text-xs text-on-surface-variant"
                          title="Every event has this"
                        >
                          <span
                            className="material-symbols-outlined text-[16px]"
                            aria-hidden="true"
                          >
                            lock
                          </span>
                          Always included
                        </span>
                      ) : (
                        <label className="inline-flex items-center gap-2 text-sm text-on-surface cursor-pointer">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-primary"
                            checked={inStudio}
                            onChange={(e) => toggleModule(m.key, e.target.checked)}
                          />
                          <span>
                            {inStudio ? 'In Studio' : 'Off'}
                            <span className="sr-only"> — {m.label} in Studio</span>
                          </span>
                        </label>
                      )}
                    </div>
                    <div>
                      {rule.kind === 'toggle' ? (
                        <label className="inline-flex items-center gap-2 text-sm text-on-surface cursor-pointer">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-primary"
                            checked={!draft.hiddenInApp.includes(rule.menuKey)}
                            onChange={(e) => toggleApp(rule.menuKey, e.target.checked)}
                          />
                          <span>
                            {draft.hiddenInApp.includes(rule.menuKey)
                              ? 'Hidden'
                              : 'In the app menu'}
                            <span className="sr-only"> — {m.label} for attendees</span>
                          </span>
                        </label>
                      ) : (
                        <span className="text-xs text-on-surface-variant">{rule.text}</span>
                      )}
                    </div>
                    <div className="min-w-0">{statusCell(m)}</div>
                    <div className="col-span-2 md:col-span-1 md:w-14 md:text-right">
                      <Link
                        href={openHref(m.key)}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        Open<span className="sr-only"> {m.label}</span>
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {/* App-only items (no Studio module) */}
        <section
          aria-labelledby="mv-app-only"
          className="mt-4 bg-surface-container-lowest border border-outline-variant rounded-ui-lg"
        >
          <h2 id="mv-app-only" className="px-4 pt-3 text-sm font-semibold text-on-surface">
            App-only items
          </h2>
          <p className="px-4 pb-2 text-xs text-on-surface-variant">
            These are in the attendee app but have nothing to manage in Studio.
          </p>
          <ul>
            {APP_ONLY_ITEMS.map((item) => {
              const shown =
                item.key === 'chats' ? draft.chatEnabled : !draft.hiddenInApp.includes(item.key);
              return (
                <li
                  key={item.key}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-outline-variant"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-on-surface">{item.label}</p>
                    <p className="text-xs text-on-surface-variant">{item.description}</p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary"
                      checked={shown}
                      onChange={(e) =>
                        item.key === 'chats'
                          ? update((s) => ({ ...s, chatEnabled: e.target.checked }))
                          : toggleApp(item.key, e.target.checked)
                      }
                    />
                    <span>
                      {shown ? 'In the app' : 'Off'}
                      <span className="sr-only"> — {item.label} for attendees</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      </fieldset>

      {reportState === 'error' && (
        <p className="mt-3 text-xs text-on-surface-variant">
          We couldn’t check each module’s progress just now.{' '}
          <button
            type="button"
            className="font-medium text-primary hover:underline"
            onClick={() => void loadReadiness()}
          >
            Try again
          </button>
        </p>
      )}

      {/* Change summary and Save (US1/AC3, SC-002) */}
      {dirty && !readOnly && (
        <div
          className="sticky bottom-0 mt-6 -mx-1 px-4 py-3 bg-surface-container-lowest border border-outline-variant rounded-ui-lg shadow-elev-2"
          role="region"
          aria-label="Unsaved changes"
        >
          <p className="text-sm font-semibold text-on-surface">What will change</p>
          <ul className="mt-1 max-h-32 overflow-y-auto text-sm text-on-surface list-disc pl-5 space-y-0.5">
            {changes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-primary"
              onClick={() => void save()}
              disabled={saving}
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setDraft(saved)}
              disabled={saving}
            >
              Discard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Header() {
  return (
    <div className="flex items-start gap-4">
      <span
        className="w-10 h-10 rounded-ui-md bg-surface-container-low text-primary flex items-center justify-center flex-shrink-0"
        aria-hidden="true"
      >
        <span className="material-symbols-outlined text-[22px]">tune</span>
      </span>
      <div className="min-w-0">
        <h1 className="font-headline-md text-headline-md text-on-surface">Modules & visibility</h1>
        <p className="text-body-sm font-body-sm text-on-surface-variant mt-1">
          What your team works on in Studio, what attendees see in the app, and how far along each
          part is.
        </p>
      </div>
    </div>
  );
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, '-');
