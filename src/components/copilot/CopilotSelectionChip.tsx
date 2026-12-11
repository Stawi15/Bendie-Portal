'use client';

/** Feature 067b — "Showing N from Copilot · Clear" on a list page opened from "Show these". */
export function CopilotSelectionChip({ count, onClear }: { count: number; onClear: () => void }) {
  return (
    <div className="inline-flex items-center gap-1 h-8 pl-2.5 pr-1 rounded-ui-md border border-primary/30 bg-primary/5 text-xs font-medium text-on-surface" role="status">
      <span className="material-symbols-outlined text-[14px] text-primary" aria-hidden="true">
        auto_awesome
      </span>
      <span className="tabular-nums">
        Showing {count} from Copilot
      </span>
      <button type="button" onClick={onClear} className="h-6 px-1.5 rounded-ui-sm text-primary hover:bg-primary/10">
        Clear<span className="sr-only"> Copilot selection</span>
      </button>
    </div>
  );
}
