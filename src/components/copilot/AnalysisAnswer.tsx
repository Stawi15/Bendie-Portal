'use client';

/**
 * Feature 067b — an analysis answer under a Copilot reply. The plan the server checked is
 * checked again here against the real sources, the rows are loaded in the browser (lists with
 * the organiser's own access, sheets from this conversation) and counted here. Nothing goes
 * back to the AI: the figures sentence and "How this was counted" are written by code.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { catalogFor, type CatalogField, type ListKey } from '@/lib/ai/analysis/catalog';
import { checkPlan, type AnalysisPlan } from '@/lib/ai/analysis/plan';
import { ListUnavailableError, loadPlanSources, sourceKey, type AnalysisSheet } from '@/lib/ai/analysis/load';
import { cellText, describePlan, figuresSentence, runPlan, type AnalysisResult } from '@/lib/ai/analysis/run';
import { downloadTable, exportFileName } from '@/lib/export/table';
import { saveSelection, SELECTION_PAGES } from '@/lib/copilotSelection';

const SHOWN_ROWS = 50;
const TIMEOUT_MS = 15_000;

type State = { status: 'running' } | { status: 'error'; message: string; retry: boolean } | { status: 'done'; result: AnalysisResult; described: string };

/** The table an answer shows and downloads: headers plus text cells. */
function tableOf(r: AnalysisResult): { headers: string[]; rows: string[][] } | null {
  if (r.kind === 'count') return r.rows && r.columns ? { headers: r.columns.map((c) => c.label), rows: r.rows.map((row) => r.columns!.map((c) => cellText(row.cells[c.name]))) } : null;
  if (r.kind === 'groups') return { headers: [r.column.label, 'Count'], rows: r.groups.map((g) => [g.label || '(empty)', String(g.count)]) };
  const cols: CatalogField[] = r.columns;
  return { headers: cols.map((c) => c.label), rows: r.rows.map((row) => cols.map((c) => cellText(row.cells[c.name]))) };
}

/** The list a "Show these" opens, when the rows are records of a list page that can narrow. */
function selectionList(r: AnalysisResult): ListKey | null {
  if (r.kind !== 'rows' && r.kind !== 'duplicates' && r.kind !== 'compare' && !(r.kind === 'count' && r.rows)) return null;
  const from = r.kind === 'compare' && r.keep === 'only_in_other' ? r.other : r.source;
  return from.kind === 'list' && from.rowKey && SELECTION_PAGES[from.list] ? from.list : null;
}

export function AnalysisAnswer({ eventId, analysis, sheets }: { eventId: string; analysis: { plan: AnalysisPlan; intro: string }; sheets: AnalysisSheet[] }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ status: 'running' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    setState({ status: 'running' });
    (async () => {
      const catalog = catalogFor({ planner: true, sheets: sheets.map((s) => s.catalog) });
      const checked = checkPlan(analysis.plan, catalog);
      if (!checked.ok) return setState({ status: 'error', message: checked.reason, retry: false });
      const plan = checked.plan;
      const refs = [plan.source, ...plan.steps.flatMap((s) => (s.op === 'compare' ? [s.with] : []))];
      try {
        const data = await loadPlanSources({ eventId, client: supabase, sheets, signal: ctrl.signal }, refs);
        if (ctrl.signal.aborted) throw new DOMException('timeout', 'AbortError');
        const result = runPlan(plan, catalog, (ref) => data.get(sourceKey(ref)) ?? []);
        setState({ status: 'done', result, described: describePlan(plan, catalog) });
      } catch (e) {
        if (e instanceof ListUnavailableError) return setState({ status: 'error', message: e.message, retry: false });
        if (e instanceof Error && e.message === 'sheet_missing')
          return setState({ status: 'error', message: 'That sheet is no longer in this conversation. Attach it again and ask once more.', retry: false });
        if (ctrl.signal.aborted) return setState({ status: 'error', message: 'Counting took too long. Try again, or ask about fewer rows.', retry: true });
        setState({ status: 'error', message: 'Couldn’t count this. Check your connection and try again.', retry: true });
      } finally {
        clearTimeout(timer);
      }
    })();
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // The plan and sheets of a message don't change; `attempt` re-runs after "Try again".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, attempt]);

  const result = state.status === 'done' ? state.result : null;
  const table = useMemo(() => (result ? tableOf(result) : null), [result]);
  const list = result ? selectionList(result) : null;

  const showThese = useCallback(() => {
    if (!result || !list || result.kind === 'groups' || !result.rows) return;
    const href = saveSelection(eventId, list, result.rows.map((r) => r.id));
    if (!href) return void toast.error('Too many rows to show on the page. Narrow the question first.');
    router.push(href);
  }, [eventId, list, result, router]);

  const download = useCallback(() => {
    if (!table) return;
    downloadTable(exportFileName(null, 'copilot-answer'), 'Copilot answer', table, 'csv').catch(() => toast.error('Couldn’t download the file'));
  }, [table]);

  if (state.status === 'running')
    return (
      <p className="text-sm text-on-surface-variant inline-flex items-center gap-2" aria-live="polite">
        <span className="h-2 w-2 rounded-full bg-primary motion-safe:animate-pulse" aria-hidden="true" />
        Counting…
      </p>
    );

  if (state.status === 'error')
    return (
      <div role="alert" className="rounded-ui-md border border-status-warning-border bg-status-warning-bg text-status-warning-fg text-sm p-3">
        {state.message}
        {state.retry && (
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="ml-2 font-medium underline">
            Try again
          </button>
        )}
      </div>
    );

  const r = state.result;
  const empty = r.total === 0;
  const shown = table ? table.rows.slice(0, SHOWN_ROWS) : [];

  return (
    <div className="rounded-ui-md border border-outline-variant" aria-live="polite">
      <div className="px-3 py-2 border-b border-outline-variant">
        <p className="text-sm font-medium text-on-surface tabular-nums">{figuresSentence(r)}</p>
        {r.unreadableDates > 0 && (
          <p className="text-xs text-on-surface-variant tabular-nums">
            {r.unreadableDates} {r.unreadableDates === 1 ? 'date' : 'dates'} couldn’t be read and {r.unreadableDates === 1 ? 'was' : 'were'} left out.
          </p>
        )}
        {r.kind === 'compare' && <p className="text-xs text-on-surface-variant">Nothing was changed. To add or update people, use the import screen.</p>}
        <details className="mt-1 text-xs text-on-surface-variant">
          <summary className="cursor-pointer select-none font-medium text-primary">How this was counted</summary>
          <p className="mt-1">{state.described}</p>
        </details>
      </div>

      {empty ? (
        <p className="px-3 py-2 text-sm text-on-surface-variant">None.</p>
      ) : (
        table &&
        shown.length > 0 && (
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0">
                <tr>
                  {table.headers.map((h) => (
                    <th key={h} scope="col" className="bg-surface-container-low text-xs font-semibold text-on-surface-variant px-3 h-row-compact text-left whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((row, i) => (
                  <tr key={i} className="border-t border-outline-variant">
                    {row.map((v, j) => (
                      <td key={j} className="px-3 h-row-compact text-on-surface tabular-nums whitespace-nowrap max-w-[16rem] truncate" title={v}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {!empty && (table || list) && (
        <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 border-t border-outline-variant">
          {table && table.rows.length > SHOWN_ROWS && (
            <span className="text-xs text-on-surface-variant tabular-nums mr-auto">
              First {SHOWN_ROWS} of {table.rows.length} shown
            </span>
          )}
          {list && (
            <button type="button" onClick={showThese} className="inline-flex items-center gap-1 h-8 px-2.5 rounded-ui-md border border-outline-variant text-xs font-medium text-primary hover:bg-primary/5">
              Show these
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          )}
          {table && (
            <button type="button" onClick={download} className="inline-flex items-center gap-1 h-8 px-2.5 rounded-ui-md border border-outline-variant text-xs font-medium text-primary hover:bg-primary/5">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                download
              </span>
              Download as CSV
            </button>
          )}
        </div>
      )}
    </div>
  );
}
