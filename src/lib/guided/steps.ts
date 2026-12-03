/**
 * Feature 048a — Guided build steps (doc 19 "Two modes, one dataset"). Steps are not new
 * rules: they group the event's readiness results (034) in journey order. Pure functions,
 * unit-tested in steps.test.ts.
 */
import { v2ActiveKey } from '@/lib/eventAreas';
import { EVENT_SECTIONS } from '@/lib/eventSectionMeta';
import type { Area, Headline, ReadinessReport, RuleResult } from '@/lib/readiness/types';

export type StepId = 'details' | 'appearance' | 'speakers' | 'agenda' | 'run' | 'access' | 'logistics' | 'content' | 'golive';

type StepDef = { id: StepId; label: string; icon: string; /** Studio 2.0 page keys (after v2ActiveKey) that belong to the step. */ pages: string[]; /** Where the step opens when nothing in it is open. */ home: string };

/** Doc 19's "content modules": the Content area's pages plus Activities and Excursions. */
const CONTENT_PAGES = EVENT_SECTIONS.filter((s) => s.area === 'content' || s.key === 'activities' || s.key === 'excursions').map((s) => s.key);

/** Journey order (doc 19 J2, with the Planner steps where they belong). */
export const STEP_DEFS: StepDef[] = [
  { id: 'details', label: 'Event details', icon: 'edit_note', pages: ['basics'], home: 'basics' },
  { id: 'appearance', label: 'App appearance', icon: 'palette', pages: ['hero', 'terminology'], home: 'hero' },
  { id: 'speakers', label: 'Speakers', icon: 'record_voice_over', pages: ['facilitators'], home: 'facilitators' },
  { id: 'agenda', label: 'Agenda', icon: 'calendar_month', pages: ['agenda'], home: 'agenda' },
  { id: 'run', label: 'Run of show', icon: 'view_timeline', pages: ['run-of-show'], home: 'run-of-show' },
  { id: 'access', label: 'Attendees & access', icon: 'badge', pages: ['members', 'networking', 'everyone', 'team-access'], home: 'members' },
  { id: 'logistics', label: 'Logistics', icon: 'local_shipping', pages: ['planner-people', 'planner-logistics', 'planner-tasks', 'planner-vendors', 'planner-checklist'], home: 'planner-people' },
  { id: 'content', label: 'Content', icon: 'article', pages: CONTENT_PAGES, home: 'emergency' },
  { id: 'golive', label: 'Go-live check', icon: 'rocket_launch', pages: ['dashboard'], home: 'dashboard' },
];

/** A result whose fix page isn't listed above goes by its readiness area. */
const STEP_OF_AREA: Record<Area, StepId> = { setup: 'details', programme: 'agenda', people: 'access', logistics: 'logistics', content: 'content' };

export type GuidedStep = {
  id: StepId;
  label: string;
  icon: string;
  done: boolean;
  /** Counted checks in the step (blocking, warning, recommended). */
  total: number;
  open: number;
  blocking: number;
  /** Studio 2.0 page key to open: the first open item's page, else the step's home. */
  page: string;
};

/** Checks that count: blocking, warning or recommended, done or with an issue (not "doesn't apply" or unreadable). */
export function counts(r: RuleResult): boolean {
  return (r.severity === 'blocking' || r.severity === 'warning' || r.severity === 'recommended') && (r.status === 'done' || r.status === 'issue');
}

/** The Studio 2.0 page a result is fixed on ('dashboard' for whole-event checks). */
export function pageOf(r: RuleResult): string {
  return v2ActiveKey(r.fix?.section ?? 'dashboard') ?? 'dashboard';
}

export function stepOf(r: RuleResult): StepId {
  const page = pageOf(r);
  // Whole-event checks (fixed from the Overview) belong to the setup they're about.
  if (page === 'dashboard') return STEP_OF_AREA[r.area];
  return STEP_DEFS.find((s) => s.pages.includes(page))?.id ?? STEP_OF_AREA[r.area];
}

export function buildSteps(report: ReadinessReport): GuidedStep[] {
  const byStep = new Map<StepId, RuleResult[]>();
  for (const r of report.results.filter(counts)) {
    const id = stepOf(r);
    byStep.set(id, [...(byStep.get(id) ?? []), r]);
  }
  const steps: GuidedStep[] = [];
  for (const def of STEP_DEFS) {
    if (def.id === 'golive') continue;
    const rs = byStep.get(def.id) ?? [];
    if (rs.length === 0) continue;
    const openRs = rs.filter((r) => r.status === 'issue');
    // Open the worst open item first: blocking, then warning, then recommended.
    const rank = (r: RuleResult) => (r.severity === 'blocking' ? 0 : r.severity === 'warning' ? 1 : 2);
    const first = [...openRs].sort((a, b) => rank(a) - rank(b))[0];
    const firstPage = first ? pageOf(first) : null;
    steps.push({
      id: def.id,
      label: def.label,
      icon: def.icon,
      done: openRs.length === 0,
      total: rs.length,
      open: openRs.length,
      blocking: openRs.filter((r) => r.severity === 'blocking').length,
      page: firstPage && firstPage !== 'dashboard' ? firstPage : def.home,
    });
  }
  if (steps.length > 0) {
    const blocking = report.results.filter((r) => r.status === 'issue' && r.severity === 'blocking').length;
    steps.push({ id: 'golive', label: 'Go-live check', icon: 'rocket_launch', done: report.headline !== 'not_ready', total: 1, open: report.headline === 'not_ready' ? 1 : 0, blocking, page: 'dashboard' });
  }
  return steps;
}

/** The step for the page being shown (Studio 2.0 key), if any. */
export function currentStepId(steps: GuidedStep[], activeKey: string | null): StepId | null {
  const key = v2ActiveKey(activeKey);
  if (!key) return null;
  if (key === 'dashboard') return steps.some((s) => s.id === 'golive') ? 'golive' : null;
  const def = STEP_DEFS.find((d) => d.pages.includes(key));
  return def && steps.some((s) => s.id === def.id) ? def.id : null;
}

/** On by default for the event's creator while the event has blocking issues (doc 19). */
export function guidedDefault({ isCreator, headline }: { isCreator: boolean; headline: Headline | null }): boolean {
  return isCreator && headline === 'not_ready';
}

export const guidedStorageKey = (userId: string, eventId: string) => `bendie.guidedBuild.${userId}.${eventId}`;
