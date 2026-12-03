'use client';

import { useEffect, useId, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { downloadTable, exportFileName, type ExportFormat, type ExportTable } from '@/lib/export/table';

/*
 * Feature 048c — "Export" for a Studio 2.0 list (doc 19): CSV or Excel, built in the browser
 * from what this person can read. When the list is filtered, "Shown (N)" (default) or "All (M)".
 * A disclosure (button + choices), closed by Escape or a
 * click outside. `getTable` may read (travel does); errors show a toast and nothing downloads.
 */
export function ExportButton({
  list,
  eventName,
  count,
  getTable,
  shown,
  disabled,
}: {
  /** Shown in the file name and the sheet name, e.g. "Speakers". */
  list: string;
  eventName: string | null | undefined;
  /** Rows in the list, when known (shown in the button's label for screen readers). */
  count?: number;
  getTable: () => ExportTable | Promise<ExportTable>;
  /** 048c review: the rows on screen when the list is filtered or searched. Offered (and chosen by default) when fewer than all. */
  shown?: { count: number; getTable: () => ExportTable };
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const narrowed = !!shown && count != null && shown.count < count;
  const [scope, setScope] = useState<'shown' | 'all'>('shown');
  const scopeName = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        wrap.current?.querySelector<HTMLButtonElement>('button')?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const run = async (format: ExportFormat) => {
    setOpen(false);
    setBusy(true);
    try {
      const table = narrowed && scope === 'shown' ? shown!.getTable() : await getTable();
      await downloadTable(exportFileName(eventName, list), list, table, format);
      toast.success(`Exported ${table.rows.length} ${table.rows.length === 1 ? 'row' : 'rows'}`);
    } catch (err) {
      console.error('Export failed', err);
      toast.error('Couldn’t export. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const option = 'w-full text-left flex items-center gap-2 px-3 h-control rounded-ui-sm text-sm text-on-surface hover:bg-surface-container-low';
  return (
    <div ref={wrap} className="relative inline-block">
      <button
        type="button"
        className="btn-secondary"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setScope('shown');
          setOpen((v) => !v);
        }}
        disabled={disabled || busy}
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          download
        </span>
        {busy ? 'Exporting…' : 'Export'}
        {count != null && <span className="sr-only"> {count} {list.toLowerCase()}</span>}
      </button>
      {open && (
        <div id={menuId} className="absolute right-0 z-30 mt-1 w-60 p-1 bg-surface-container-lowest border border-outline-variant rounded-ui-md shadow-elev-2">
          {narrowed && (
            <fieldset className="px-3 pt-1.5 pb-2 mb-1 border-b border-outline-variant">
              <legend className="sr-only">Which rows</legend>
              {(['shown', 'all'] as const).map((v) => (
                <label key={v} className="flex items-center gap-2 h-8 text-sm text-on-surface">
                  <input type="radio" name={scopeName} checked={scope === v} onChange={() => setScope(v)} />
                  {v === 'shown' ? `Shown (${shown!.count})` : `All (${count})`}
                </label>
              ))}
            </fieldset>
          )}
          <button type="button" className={option} onClick={() => void run('xlsx')} autoFocus={!narrowed}>
            <span className="material-symbols-outlined text-[18px] text-on-surface-variant" aria-hidden="true">
              table_view
            </span>
            Excel (.xlsx)
          </button>
          <button type="button" className={option} onClick={() => void run('csv')}>
            <span className="material-symbols-outlined text-[18px] text-on-surface-variant" aria-hidden="true">
              description
            </span>
            CSV (.csv)
          </button>
          {!narrowed && <p className="px-3 pt-1 pb-1.5 text-[11px] text-on-surface-variant">The whole list, as you can see it.</p>}
        </div>
      )}
    </div>
  );
}
