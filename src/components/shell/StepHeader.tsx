'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { StatusBadge } from '@/components/data/StatusBadge';
import { useGuided } from '@/components/shell/GuidedBuildContext';
import { useCopilot } from '@/components/copilot/CopilotProvider';
import { STEP_SUGGESTIONS, stepIssues, stepPosition } from '@/lib/guided/setupMode';

/*
 * Feature 060 (Phase 9b) — setup mode's step header, above a page that belongs to a Guided build
 * step (only while the Guided build is on): where you are in the journey, what's still needed
 * here (the step's open readiness items, worst first), Back/Next step, and Copilot suggestions
 * that fill the Copilot's box (never sent for you: proposals need your own text).
 */
export function StepHeader() {
  const { eventId } = useParams<{ eventId: string }>();
  const guided = useGuided();
  const copilot = useCopilot();
  if (!guided.on || !guided.report) return null;
  const pos = stepPosition(guided.steps, guided.current);
  if (!pos) return null;
  const { step, index, total, previous, next } = pos;
  const issues = stepIssues(guided.report, step.id);
  const suggestions = copilot?.enabled ? (STEP_SUGGESTIONS[step.id] ?? []) : [];
  const href = (page: string) => `/portal/events/${eventId}/${page}`;

  return (
    <section aria-label={`Guided build: step ${index} of ${total}, ${step.label}`} className="mb-4 rounded-ui-lg border border-outline-variant bg-surface-container-low px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-on-surface-variant">
          <span className="font-medium text-on-surface">
            Step {index} of {total}
          </span>{' '}
          · {step.label}
        </p>
        {step.done ? (
          <StatusBadge.Done>Done</StatusBadge.Done>
        ) : step.blocking > 0 ? (
          <StatusBadge.Blocking>{step.blocking} blocking</StatusBadge.Blocking>
        ) : (
          <StatusBadge.Neutral icon="radio_button_unchecked">{step.open} to do</StatusBadge.Neutral>
        )}
      </div>
      {issues.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-sm text-on-surface">
          {issues.map((r) => (
            <li key={r.id} className="flex items-start gap-1.5">
              <span className={`material-symbols-outlined text-[16px] mt-0.5 ${r.severity === 'blocking' ? 'text-status-blocking-fg' : 'text-on-surface-variant'}`} aria-hidden="true">
                {r.severity === 'blocking' ? 'error' : 'arrow_right'}
              </span>
              <span>
                {r.title}
                {r.severity === 'blocking' && <span className="sr-only"> (blocking)</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {step.done && issues.length === 0 && <p className="mt-1 text-sm text-on-surface-variant">Nothing left to do in this step.</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {suggestions.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => copilot?.compose(s.prompt)}
            className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1 text-xs font-medium text-primary hover:border-primary/40 hover:bg-primary/5"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              auto_awesome
            </span>
            {s.label}
          </button>
        ))}
        <span className="ml-auto flex flex-wrap gap-2">
          {previous && (
            <Link href={href(previous.page)} className="btn-secondary text-xs py-1.5 inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              {previous.label}
            </Link>
          )}
          {next && (
            <Link href={href(next.page)} className="btn-primary text-xs py-1.5 inline-flex items-center gap-1">
              Next: {next.label}
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          )}
        </span>
      </div>
    </section>
  );
}

/**
 * 060 review fix 1: while the step header shows (Guided build on, page in a step), the page
 * footer's Previous/Next (next page) is hidden, so there's one "Next" and it means the next step.
 */
export function useStepHeaderShown(): boolean {
  const guided = useGuided();
  return guided.on && !!guided.report && !!stepPosition(guided.steps, guided.current);
}
