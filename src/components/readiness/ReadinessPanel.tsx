'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { StatusBadge } from '@/components/data/StatusBadge';
import { ReadinessBadge } from '@/components/readiness/ReadinessBadge';
import { AREA_LABELS, type ReadinessReport, type RuleResult } from '@/lib/readiness/types';

/*
 * Feature 034 — an event's readiness report (Studio 2.0 Overview): the headline,
 * per-area counts, What's next, issues by severity with why and a fix link, done
 * items with their evidence, and collapsed optional items. Computed on the server
 * as the signed-in person (GET /api/events/[eventId]/readiness).
 */

function fixHref(eventId: string, r: RuleResult) {
  return r.fix && r.fix.section !== 'dashboard' ? `/portal/events/${eventId}/${r.fix.section}` : null;
}

function SeverityBadge({ r }: { r: RuleResult }) {
  if (r.status === 'not_available') return <StatusBadge.Neutral icon="visibility_off">Not available</StatusBadge.Neutral>;
  if (r.status === 'error') return <StatusBadge.Neutral icon="error">Couldn’t check</StatusBadge.Neutral>;
  if (r.status === 'done') return <StatusBadge.Done>Done</StatusBadge.Done>;
  if (r.severity === 'blocking') return <StatusBadge.Blocking>Blocking</StatusBadge.Blocking>;
  if (r.severity === 'warning') return <StatusBadge.Warning>Warning</StatusBadge.Warning>;
  if (r.severity === 'info') return <StatusBadge.Info>Note</StatusBadge.Info>;
  return <StatusBadge.Neutral>{r.severity === 'optional' ? 'Optional' : 'To do'}</StatusBadge.Neutral>;
}

function ResultRow({ eventId, r, showWhy = true }: { eventId: string; r: RuleResult; showWhy?: boolean }) {
  const href = fixHref(eventId, r);
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-1 px-4 py-3">
      <span className="w-28 flex-shrink-0 pt-0.5">
        <SeverityBadge r={r} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-on-surface">{r.title}</span>
        {r.detail && <span className="block text-sm text-on-surface-variant">{r.detail}</span>}
        {showWhy && r.status === 'issue' && <span className="block text-xs text-on-surface-variant mt-0.5">{r.why}</span>}
      </span>
      {href && r.status !== 'done' && (
        <Link href={href} className="h-control inline-flex items-center gap-1 px-3 rounded-ui-md text-sm font-medium text-primary hover:bg-primary/5">
          Fix<span className="sr-only">: {r.title}</span>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_forward
          </span>
        </Link>
      )}
    </li>
  );
}

function Group({ title, eventId, results, collapsed = false, showWhy = true }: { title: string; eventId: string; results: RuleResult[]; collapsed?: boolean; showWhy?: boolean }) {
  if (results.length === 0) return null;
  const list = (
    <ul className="divide-y divide-outline-variant">
      {results.map((r) => (
        <ResultRow key={r.id} eventId={eventId} r={r} showWhy={showWhy} />
      ))}
    </ul>
  );
  return collapsed ? (
    <details className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg group">
      <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-on-surface flex items-center gap-1">
        <span className="material-symbols-outlined text-[18px] transition-transform group-open:rotate-90" aria-hidden="true">
          chevron_right
        </span>
        {title} <span className="font-normal text-on-surface-variant">({results.length})</span>
      </summary>
      <div className="border-t border-outline-variant">{list}</div>
    </details>
  ) : (
    <section className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg overflow-hidden" aria-label={title}>
      <h2 className="px-4 py-2.5 text-sm font-semibold text-on-surface bg-surface-container-low border-b border-outline-variant">
        {title} <span className="font-normal text-on-surface-variant">({results.length})</span>
      </h2>
      {list}
    </section>
  );
}

export function ReadinessPanel({ eventId }: { eventId: string }) {
  const [report, setReport] = useState<ReadinessReport | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setState('loading');
      try {
        const res = await fetch(`/api/events/${eventId}/readiness`, { signal, cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        setReport((await res.json()) as ReadinessReport);
        setState('ready');
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setState('error');
      }
    },
    [eventId]
  );

  useEffect(() => {
    const c = new AbortController();
    void load(c.signal);
    return () => c.abort();
  }, [load]);

  if (state === 'loading' && !report)
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Checking readiness">
        <div className="h-24 rounded-ui-lg bg-surface-container-low animate-pulse" />
        <div className="h-40 rounded-ui-lg bg-surface-container-low animate-pulse" />
      </div>
    );
  if (state === 'error' || !report)
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg py-10 text-center">
        <p className="material-symbols-outlined text-5xl text-on-surface-variant/40" aria-hidden="true">
          error
        </p>
        <p className="font-medium text-on-surface mt-2">We couldn’t check this event’s readiness.</p>
        <button type="button" className="btn-secondary mt-4" onClick={() => void load()}>
          Try again
        </button>
      </div>
    );

  const r = report.results;
  const issues = (sev: RuleResult['severity']) => r.filter((x) => x.severity === sev && x.status === 'issue');
  const blocking = issues('blocking');
  const warnings = issues('warning');
  const todo = issues('recommended');
  const done = r.filter((x) => x.status === 'done' && x.severity !== 'info' && x.severity !== 'optional');
  const optional = r.filter((x) => x.severity === 'optional' && (x.status === 'done' || x.status === 'issue'));
  const notes = r.filter((x) => x.severity === 'info');
  const unknown = r.filter((x) => x.status === 'not_available' || x.status === 'error');
  const recDone = report.areas.reduce((n, a) => n + a.recommendedDone, 0);
  const recTotal = report.areas.reduce((n, a) => n + a.recommendedTotal, 0);
  const next = report.next;
  const nextHref = next ? fixHref(eventId, next) : null;

  return (
    <div className="space-y-4">
      <section aria-label="Readiness" className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-4">
        <div className="flex flex-wrap items-center gap-3">
          <ReadinessBadge headline={report.headline} className="text-sm px-3 py-1" />
          <p className="text-sm text-on-surface-variant" aria-live="polite">
            Blocking {blocking.length} · Warnings {warnings.length} · Recommended {recDone} of {recTotal}
          </p>
          <button type="button" onClick={() => void load()} className="ml-auto h-control px-3 rounded-ui-md text-sm text-primary hover:bg-primary/5" disabled={state === 'loading'}>
            {state === 'loading' ? 'Checking…' : 'Check again'}
          </button>
        </div>
        {next && (
          <div className="mt-4 rounded-ui-md border border-primary/30 bg-primary/5 p-3 flex flex-wrap items-center gap-3">
            <span className="material-symbols-outlined text-primary" aria-hidden="true">
              flag
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold uppercase tracking-wide text-primary">What’s next</span>
              <span className="block text-sm font-medium text-on-surface">{next.title}</span>
              <span className="block text-xs text-on-surface-variant">{next.detail ? `${next.detail} · ` : ''}{next.why}</span>
            </span>
            {nextHref && (
              <Link href={nextHref} className="btn-primary">
                Fix this
              </Link>
            )}
          </div>
        )}
        <ul className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {report.areas
            .filter((a) => r.some((x) => x.area === a.area && x.status !== 'not_applicable' && x.severity !== 'optional' && x.severity !== 'info'))
            .map((a) => (
              <li key={a.area} className="rounded-ui-md border border-outline-variant px-3 py-2">
                <span className="block text-xs font-semibold text-on-surface">{AREA_LABELS[a.area]}</span>
                <span className="block text-xs text-on-surface-variant">
                  {a.blocking > 0 && <span className="text-status-blocking-fg font-medium">{a.blocking} blocking · </span>}
                  {a.warnings > 0 && <span className="text-status-warning-fg font-medium">{a.warnings} warning{a.warnings === 1 ? '' : 's'} · </span>}
                  {a.recommendedTotal > 0 ? `${a.recommendedDone} of ${a.recommendedTotal} recommended` : a.blocking + a.warnings === 0 ? 'All clear' : ''}
                </span>
              </li>
            ))}
        </ul>
      </section>

      <Group title="Blocking" eventId={eventId} results={blocking} />
      <Group title="Warnings" eventId={eventId} results={warnings} />
      <Group title="Recommended" eventId={eventId} results={todo} />
      <Group title="Done" eventId={eventId} results={done} collapsed showWhy={false} />
      <Group title="Optional (modules not chosen)" eventId={eventId} results={optional} collapsed />
      <Group title="Notes" eventId={eventId} results={notes} collapsed showWhy={false} />
      <Group title="Not available to you" eventId={eventId} results={unknown} collapsed showWhy={false} />
    </div>
  );
}
