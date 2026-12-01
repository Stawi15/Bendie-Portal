/**
 * Feature 035 — move a row up or down in its saved order. Shown only while the
 * list is in saved order; callers stop row-open clicks from these buttons.
 */
export function ReorderButtons({
  label,
  canUp,
  canDown,
  onMove,
  disabled,
}: {
  /** The row's name, for "Move <label> up". */
  label: string;
  canUp: boolean;
  canDown: boolean;
  onMove: (dir: 'up' | 'down') => void;
  disabled?: boolean;
}) {
  const btn = 'h-8 w-8 inline-flex items-center justify-center rounded-ui-sm text-on-surface-variant hover:text-primary hover:bg-primary/5 disabled:opacity-30 disabled:cursor-not-allowed';
  return (
    <span className="inline-flex items-center" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <button type="button" className={btn} disabled={disabled || !canUp} onClick={() => onMove('up')} aria-label={`Move ${label} up`}>
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          arrow_upward
        </span>
      </button>
      <button type="button" className={btn} disabled={disabled || !canDown} onClick={() => onMove('down')} aria-label={`Move ${label} down`}>
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          arrow_downward
        </span>
      </button>
    </span>
  );
}
