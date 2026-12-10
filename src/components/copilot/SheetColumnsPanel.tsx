'use client';

import { useMemo } from 'react';
import { FindingsList, sheetSummaryOf, type TrayItem } from '@/components/copilot/AttachmentChips';
import { defaultDecisions, headingsLookLikeData, type ColumnDecision } from '@/lib/ai/sheetSummary';

/*
 * Feature 067a — "Columns shared with Copilot" (FR-012–FR-014). The organiser sees each column,
 * its type and masked examples, and can untick any column; sensitive columns are locked out.
 * Only this summary is sent — never the rows.
 */

const TYPE_LABELS: Record<string, string> = { text: 'Text', number: 'Number', date: 'Date', email: 'Email', phone: 'Phone', yesno: 'Yes/no' };

export function SheetColumnsPanel({ item, onChange }: { item: TrayItem; onChange: (sheet: NonNullable<TrayItem['sheet']>) => void }) {
  const sheet = item.sheet!;
  const tab = sheet.workbook.sheets[sheet.tab];
  const summary = useMemo(() => sheetSummaryOf(item), [item]);
  const byHeading = new Map(summary?.columns.map((c) => [c.heading, c]) ?? []);
  const noHeader = headingsLookLikeData(tab.headers);

  const set = (heading: string, decision: ColumnDecision) => onChange({ ...sheet, decisions: { ...sheet.decisions, [heading]: decision } });
  const shared = tab.headers.filter((h) => sheet.decisions[h] === 'shared').length;

  return (
    <section className="rounded-ui-md border border-outline-variant bg-surface-container-lowest p-3 space-y-2 text-xs" aria-label={`Columns shared with Copilot from ${item.name}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-on-surface">Columns shared with Copilot</h3>
        {sheet.workbook.sheets.length > 1 && (
          <label className="inline-flex items-center gap-1.5 text-on-surface-variant">
            Sheet
            <select
              className="input h-8 py-0 text-xs"
              value={sheet.tab}
              onChange={(e) => {
                const index = Number(e.target.value);
                onChange({ ...sheet, tab: index, decisions: defaultDecisions(sheet.workbook.sheets[index].headers) });
              }}
            >
              {sheet.workbook.sheets.map((s, i) => (
                <option key={s.name} value={i}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="text-on-surface-variant">
        <span className="tabular-nums">{tab.rows.length.toLocaleString()}</span> rows. Copilot gets the headings, types and a few masked examples of the ticked columns, never the rows.{' '}
        <span className="tabular-nums">{shared}</span> of <span className="tabular-nums">{tab.headers.length}</span> shared.
      </p>
      {noHeader && (
        <p role="note" className="rounded-ui-sm border border-status-warning-border bg-status-warning-bg px-2 py-1.5 text-status-warning-fg">
          The first row looks like data, not headings. Add a heading row to the file so Copilot can tell what each column is.
        </p>
      )}
      <ul className="divide-y divide-outline-variant/60 max-h-64 overflow-y-auto custom-scrollbar">
        {tab.headers.map((h) => {
          const decision = sheet.decisions[h] ?? 'shared';
          const col = byHeading.get(h.slice(0, 80));
          const id = `col-${item.id}-${h}`;
          if (decision === 'sensitive') {
            return (
              <li key={h} className="flex items-center gap-2 py-1.5 text-on-surface-variant">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  lock
                </span>
                <span className="truncate font-medium">{h}</span>
                <span className="ml-auto whitespace-nowrap">Not shared (sensitive)</span>
              </li>
            );
          }
          return (
            <li key={h} className="flex items-start gap-2 py-1.5">
              <input
                id={id}
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-primary"
                checked={decision === 'shared'}
                onChange={(e) => set(h, e.target.checked ? 'shared' : 'unticked')}
              />
              <label htmlFor={id} className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate font-medium text-on-surface">{h}</span>
                  {col && <span className="text-on-surface-variant">{TYPE_LABELS[col.type]}</span>}
                </span>
                {decision === 'shared' && col?.samples.length ? (
                  <span className="block truncate text-on-surface-variant">e.g. {col.samples.join(', ')}</span>
                ) : decision === 'unticked' ? (
                  <span className="block text-on-surface-variant">Not shared</span>
                ) : null}
              </label>
            </li>
          );
        })}
      </ul>
      <FindingsList findings={summary?.findings ?? []} />
    </section>
  );
}
