/**
 * Feature 060 (Phase 9b) — setup mode: the pure parts of the step header and the finish panel,
 * built on the Guided build's steps (048a) and the readiness results. Unit tested.
 */
import { stepOf, counts, type GuidedStep, type StepId } from './steps';
import type { ReadinessReport, RuleResult } from '@/lib/readiness/types';

export type StepPosition = { index: number; total: number; step: GuidedStep; previous: GuidedStep | null; next: GuidedStep | null };

/** Where the page's step sits in the journey (1-based), with its neighbours. */
export function stepPosition(steps: GuidedStep[], current: StepId | null): StepPosition | null {
  const i = current ? steps.findIndex((s) => s.id === current) : -1;
  if (i < 0) return null;
  return { index: i + 1, total: steps.length, step: steps[i], previous: steps[i - 1] ?? null, next: steps[i + 1] ?? null };
}

const RANK = { blocking: 0, warning: 1, recommended: 2, optional: 3 } as Record<string, number>;

/** The step's open items, worst first (what the header says is still needed). */
export function stepIssues(report: ReadinessReport | null, id: StepId, max = 2): RuleResult[] {
  if (!report) return [];
  return report.results
    .filter((r) => counts(r) && r.status === 'issue' && (id === 'golive' ? r.severity === 'blocking' : stepOf(r) === id))
    .sort((a, b) => (RANK[a.severity] ?? 9) - (RANK[b.severity] ?? 9))
    .slice(0, max);
}

/**
 * Copilot suggestions per step. `prompt` is put in the Copilot's box, not sent: proposals need
 * the organiser's own text (059), so it ends where they paste it. `kind` says whether it can
 * lead to a proposal (shown only when that matters) or is a question.
 */
export type StepSuggestion = { label: string; prompt: string; kind: 'proposal' | 'question' };
export const STEP_SUGGESTIONS: Partial<Record<StepId, StepSuggestion[]>> = {
  details: [{ label: 'Write the description from my notes', prompt: 'Write the event description from these notes and propose it:\n', kind: 'proposal' }],
  speakers: [
    { label: 'Fill in missing bios', prompt: 'Propose these speaker bios (name: bio):\n', kind: 'proposal' },
    { label: 'Who is missing a bio or photo?', prompt: 'Which speakers are missing a bio or a photo?', kind: 'question' },
  ],
  agenda: [{ label: 'Any clashes?', prompt: 'Which sessions clash?', kind: 'question' }],
  content: [{ label: 'Add FAQs from my notes', prompt: 'Propose these FAQs (question and answer):\n', kind: 'proposal' }],
  access: [{ label: 'What’s missing here?', prompt: 'What still needs doing for attendees and access?', kind: 'question' }],
  appearance: [{ label: 'What’s missing here?', prompt: 'What still needs doing for the app’s appearance?', kind: 'question' }],
  golive: [{ label: 'Is the event ready?', prompt: 'Is this event ready?', kind: 'question' }],
};

/** The finish panel shows when every step is done and the event isn't blocked. */
export function journeyFinished(steps: GuidedStep[], report: ReadinessReport | null): 'ready' | 'ready_with_warnings' | null {
  if (!report || !steps.length || steps.some((s) => !s.done)) return null;
  return report.headline === 'ready' ? 'ready' : report.headline === 'ready_with_warnings' ? 'ready_with_warnings' : null;
}
