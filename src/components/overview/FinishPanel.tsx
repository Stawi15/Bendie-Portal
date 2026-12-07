'use client';

import Link from 'next/link';
import { useGuidedOptional } from '@/components/shell/GuidedBuildContext';
import { journeyFinished } from '@/lib/guided/setupMode';

/*
 * Feature 060 (Phase 9b) — the end of the guided journey, on the Overview: every Guided build
 * step is done and nothing blocks the event. The organiser publishes on Event details (the
 * Copilot never publishes or changes visibility).
 */
export function FinishPanel({ eventId }: { eventId: string }) {
  const guided = useGuidedOptional();
  if (!guided?.on) return null;
  const finished = journeyFinished(guided.steps, guided.report);
  if (!finished) return null;
  return (
    <section aria-labelledby="finish-title" className="mb-4 rounded-ui-lg border border-status-done-border bg-status-done-bg px-4 py-4">
      <h2 id="finish-title" className="text-base font-semibold text-status-done-fg inline-flex items-center gap-2">
        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
          task_alt
        </span>
        Every step is done
      </h2>
      <p className="text-sm text-on-surface mt-1">
        {finished === 'ready'
          ? 'Your event is ready. When you’re happy, publish it on Event details: you choose who can see it.'
          : 'Your event is ready to publish. A few recommendations remain (below); they don’t block publishing.'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={`/portal/events/${eventId}/basics`} className="btn-primary text-sm inline-flex items-center gap-1">
          Publish on Event details
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_forward
          </span>
        </Link>
        <button type="button" className="btn-secondary text-sm" onClick={() => guided.setOn(false)}>
          Turn off guided build
        </button>
      </div>
    </section>
  );
}
