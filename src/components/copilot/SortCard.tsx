'use client';

/**
 * Feature 067c — the "Where this goes" card under a Copilot reply (FR-003, FR-007, FR-009, FR-010).
 *
 * The server checked where things go; here the browser builds the rows from the whole sheet
 * (plus the text items), matches them against the event's records with the organiser's own access,
 * and offers each group's Review: the approval card in this reply, or the list's own import window
 * with the new rows filled in (handed over in memory only). Nothing is saved from here.
 */
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import type { AnalysisSheet } from '@/lib/ai/analysis/load';
import type { ProposalView } from '@/lib/ai/proposals';
import type { SortPayload } from '@/lib/ai/shared';
import { buildSortGroups, type SortGroup } from '@/lib/ai/sorter/build';
import { DESTINATIONS, isImportDestination, type ImportDestination } from '@/lib/ai/sorter/destinations';
import { loadExisting, type Existing } from '@/lib/ai/sorter/loadExisting';
import { handOff, MAX_HANDOFF_ROWS } from '@/lib/copilotImport';
import { StatusBadge } from '@/components/data/StatusBadge';

type Props = {
  eventId: string;
  sort: SortPayload;
  /** Group keys start with this (one card per reply). */
  keyPrefix: string;
  sheets: AnalysisSheet[];
  /** Sheets attached with the question this card answers. */
  sheetsInTurn: string[];
  proposals: ProposalView[];
  /** Decided proposal statuses reported by the approval cards. */
  proposalStatus: Record<string, ProposalView['status']>;
  done: Set<string>;
  /** Lines in the shared material that were aimed at the AI (067a), for the warning. */
  findings: number;
};

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: Existing };

const plural = (n: number, [one, many]: [string, string]) => `${n} ${n === 1 ? one : many}`;
const fieldLabel = (dest: string, key: string) => DESTINATIONS.find((d) => d.key === dest)?.fields.find((f) => f.key === key)?.label.replace(/\s*\(.*\)$/, '') ?? key;
const btn = 'inline-flex items-center gap-1 h-8 px-2.5 rounded-ui-md border border-outline-variant text-xs font-medium text-primary hover:bg-primary/5';

function stateBadge(g: SortGroup) {
  if (g.state === 'done') return <StatusBadge.Done>Done</StatusBadge.Done>;
  if (g.state === 'cannot') return <StatusBadge.Neutral icon="block">Can’t add</StatusBadge.Neutral>;
  if (g.state === 'empty') return <StatusBadge.Neutral icon="check">Nothing new</StatusBadge.Neutral>;
  return <StatusBadge.Info icon="rate_review">To review</StatusBadge.Info>;
}

export function SortCard({ eventId, sort, keyPrefix, sheets: sheetsNow, sheetsInTurn: turnNow, proposals, proposalStatus, done, findings }: Props) {
  const router = useRouter();
  // A reply's sheets don't change after it arrives: keep the ones it was answered with (stable across renders).
  const [{ sheets, sheetsInTurn }] = useState(() => ({ sheets: sheetsNow, sheetsInTurn: turnNow }));
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  const importDestinations = useMemo(() => {
    const set = new Set<ImportDestination>([...sort.columns.map((c) => c.destination), ...(Object.keys(sort.importItems) as ImportDestination[])]);
    return DESTINATIONS.map((d) => d.key).filter((k): k is ImportDestination => isImportDestination(k) && set.has(k as ImportDestination));
  }, [sort]);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoad({ status: 'loading' });
    loadExisting({ eventId, client: supabase, sheets, signal: ctrl.signal }, importDestinations, sort.studioCanEdit)
      .then((data) => !ctrl.signal.aborted && setLoad({ status: 'ready', data }))
      .catch(() => !ctrl.signal.aborted && setLoad({ status: 'error' }));
    return () => ctrl.abort();
    // `attempt` re-runs after "Try again".
  }, [eventId, attempt, sheets, importDestinations, sort.studioCanEdit]);

  const result = useMemo(() => {
    if (load.status !== 'ready') return null;
    const views = proposals.map((p) => (proposalStatus[p.id] ? { ...p, status: proposalStatus[p.id] } : p));
    return buildSortGroups({ payload: sort, keyPrefix, sheets, sheetsInTurn, existing: load.data.existing, cannotAdd: load.data.cannotAdd, proposals: views, done });
  }, [load, proposals, proposalStatus, sort, keyPrefix, sheets, sheetsInTurn, done]);

  if (load.status === 'loading')
    return (
      <p className="text-sm text-on-surface-variant inline-flex items-center gap-2" role="status">
        <span className="h-2 w-2 rounded-full bg-primary motion-safe:animate-pulse" aria-hidden="true" />
        Sorting…
      </p>
    );
  if (load.status === 'error' || !result)
    return (
      <div role="alert" className="rounded-ui-md border border-status-warning-border bg-status-warning-bg text-status-warning-fg text-sm p-3">
        Couldn’t check what the event already has. Check your connection and try again.
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className="ml-2 font-medium underline">
          Try again
        </button>
      </div>
    );

  const review = (g: SortGroup) => {
    if (!isImportDestination(g.destination) || !g.newRows.length) return;
    const d = DESTINATIONS.find((x) => x.key === g.destination)!;
    const keys = [...d.fields.map((f) => f.key), ...d.browserOnly].filter((k) => g.newRows.some((r) => r[k]));
    router.push(handOff({ eventId, destination: g.destination, groupKey: g.key, headers: keys, rows: g.newRows, note: g.from.join(' and ') || 'Copilot' }));
  };
  const openProposal = (id: string) => {
    const el = document.getElementById(`proposal-${id}`);
    el?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    el?.focus({ preventScroll: true });
  };

  const { groups, notImported, leftOut, placedSensitive, blankedIds } = result;
  const nothing = !groups.length;

  return (
    <section aria-label="Where this goes" className="rounded-ui-md border border-outline-variant">
      <div className="px-3 py-2 border-b border-outline-variant">
        <p className="text-sm font-medium text-on-surface">Where this goes</p>
        <p className="text-xs text-on-surface-variant">Nothing is saved until you approve or import it. Review each part in order.</p>
      </div>
      <p className="sr-only" role="status">
        {nothing ? '' : `${groups.filter((g) => g.state === 'done').length} of ${plural(groups.length, ['part', 'parts'])} done`}
      </p>

      {findings > 0 && (
        <p className="mx-3 mt-2 rounded-ui-sm border border-status-warning-border bg-status-warning-bg text-status-warning-fg text-xs px-2 py-1.5 inline-flex items-start gap-1">
          <span className="material-symbols-outlined text-[14px] leading-4" aria-hidden="true">warning</span>
          {plural(findings, ['line', 'lines'])} in what you shared asked Copilot to do something. {findings === 1 ? 'It was' : 'They were'} ignored and nothing came from {findings === 1 ? 'it' : 'them'}.
        </p>
      )}

      {nothing ? (
        <p className="px-3 py-2 text-sm text-on-surface-variant">Nothing here could be placed in this event.</p>
      ) : (
        <ul className="divide-y divide-outline-variant">
          {groups.map((g) => {
            const d = DESTINATIONS.find((x) => x.key === g.destination)!;
            const proposal = g.proposalId ? proposals.find((p) => p.id === g.proposalId) : undefined;
            return (
              <li key={g.key} className="px-3 py-2 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-on-surface">{g.label}</span>
                  {stateBadge(g)}
                  {g.from.length > 0 && <span className="text-xs text-on-surface-variant truncate">from {g.from.join(', ')}</span>}
                </div>
                <p className="text-xs text-on-surface-variant tabular-nums">
                  {[
                    g.newRows.length ? `${plural(g.newRows.length, d.noun)} new` : '',
                    proposal ? `${plural(proposal.items.length, ['change', 'changes'])} to approve` : '',
                    g.already.length ? `${g.already.length} already there` : '',
                    g.unclear ? `${g.unclear} unclear` : '',
                    g.missingRequired ? `${g.missingRequired} missing a required value` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Nothing new to add'}
                </p>
                {g.state === 'cannot' && <p className="text-xs text-on-surface-variant">You can’t add to this list, so it can’t be reviewed here.</p>}
                {g.notes.map((n) => (
                  <p key={n} className="text-xs text-status-warning-fg inline-flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">info</span>
                    {n}
                  </p>
                ))}
                {g.newRows.length > MAX_HANDOFF_ROWS && g.state === 'to_review' && (
                  <p className="text-xs text-on-surface-variant tabular-nums">
                    Review hands over the first {MAX_HANDOFF_ROWS}; ask again for the other {g.newRows.length - MAX_HANDOFF_ROWS}.
                  </p>
                )}
                {g.already.length > 0 && (
                  <details className="text-xs text-on-surface-variant">
                    <summary className="cursor-pointer select-none font-medium text-primary">Already there ({g.already.length})</summary>
                    <p className="mt-1">These match records the event already has, so they won’t be imported. Differences are shown so you can change them by hand.</p>
                    <ul className="mt-1 space-y-1 max-h-48 overflow-auto">
                      {g.already.map((a, i) => (
                        <li key={i}>
                          <span className="font-medium text-on-surface">{a.recordLabel || 'A record'}</span>
                          {a.differences.length ? (
                            <span>
                              {': '}
                              {a.differences.map((x) => `${fieldLabel(g.destination, x.field)} ${x.current ? `“${x.current}”` : '(empty)'} → “${x.incoming}”`).join('; ')}
                            </span>
                          ) : (
                            <span>: no differences</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {g.state === 'to_review' && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {g.newRows.length > 0 && !done.has(g.key) && (
                      <button type="button" className={btn} onClick={() => review(g)}>
                        {g.destination === 'speakers' && proposal ? 'Review new speakers' : 'Review'}
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">arrow_forward</span>
                      </button>
                    )}
                    {proposal && proposalStatusOf(proposal, g) === 'pending' && (
                      <button type="button" className={btn} onClick={() => openProposal(proposal.id)}>
                        {g.destination === 'speakers' ? 'Review profile changes' : 'Review'}
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">arrow_downward</span>
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {(notImported.length > 0 || leftOut > 0 || placedSensitive.length > 0 || blankedIds > 0) && (
        <div className="px-3 py-2 border-t border-outline-variant space-y-1 text-xs text-on-surface-variant">
          {placedSensitive.length > 0 && (
            <p>
              {placedSensitive.join(', ')}: placed on participants by your browser, without being shared with Copilot.
            </p>
          )}
          {blankedIds > 0 && <p>Sensitive-looking details (ID numbers) weren’t read.</p>}
          {leftOut > 0 && <p className="tabular-nums">{plural(leftOut, ['value was', 'values were'])} left out because {leftOut === 1 ? 'it' : 'they'} couldn’t be found in what you shared.</p>}
          {notImported.length > 0 && (
            <details>
              <summary className="cursor-pointer select-none font-medium text-primary">Not imported ({notImported.length})</summary>
              <ul className="mt-1 list-disc pl-4 space-y-0.5">
                {notImported.map((n, i) => (
                  <li key={i}>
                    <span className="text-on-surface">{n.what}</span>: {n.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

/** The proposal's current status (reported by its card, else as sent). */
function proposalStatusOf(p: ProposalView, g: SortGroup): ProposalView['status'] {
  return g.proposalStatus ?? p.status;
}
