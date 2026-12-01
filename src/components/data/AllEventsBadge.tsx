import { StatusBadge } from '@/components/data/StatusBadge';

/** Feature 035 — a row shown on every event (event_id is null). Icon + text. */
export function AllEventsBadge() {
  return (
    <StatusBadge.Info icon="public" title="Shown on every event in the attendee app">
      All events
    </StatusBadge.Info>
  );
}

/** Note inside an inspector for an "All events" row. */
export function AllEventsNote() {
  return (
    <p role="note" className="rounded-ui-md border border-status-info-border bg-status-info-bg text-status-info-fg text-xs p-3 flex gap-2">
      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
        public
      </span>
      <span>This is shown on every event. Changes here affect all of them.</span>
    </p>
  );
}
