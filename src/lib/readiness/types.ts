/**
 * Feature 034 — readiness types (contract: specs/034-event-readiness/contracts).
 * A report is derived, never stored; it holds counts and record ids only.
 */
import type { EventRow } from '../eventColumns';
import type { AgendaSession } from '../agenda';
import type { PlannerReadinessCounts } from '../plannerReadinessCounts';

export type Severity = 'blocking' | 'warning' | 'recommended' | 'optional' | 'info';
export type Area = 'setup' | 'programme' | 'people' | 'logistics' | 'content';
export const AREAS: Area[] = ['setup', 'programme', 'people', 'logistics', 'content'];
export const AREA_LABELS: Record<Area, string> = {
  setup: 'Setup',
  programme: 'Programme',
  people: 'People',
  logistics: 'Logistics',
  content: 'Content',
};

/** done · issue · doesn't apply · data not readable for this person · the check failed. */
export type ResultStatus = 'done' | 'issue' | 'not_applicable' | 'not_available' | 'error';

export type RuleResult = {
  id: string;
  area: Area;
  severity: Severity;
  title: string;
  why: string;
  /** An EVENT_SECTIONS key; the page links to /portal/events/{id}/{section}. */
  fix: { section: string } | null;
  status: ResultStatus;
  count?: number;
  total?: number;
  recordIds?: string[];
  /** Short evidence or detail, e.g. "12 sessions". */
  detail?: string;
};

export type Headline = 'not_ready' | 'ready_with_warnings' | 'ready';

export type AreaSummary = {
  area: Area;
  blocking: number;
  warnings: number;
  recommendedDone: number;
  recommendedTotal: number;
};

export type ReadinessReport = {
  eventId: string;
  headline: Headline;
  areas: AreaSummary[];
  results: RuleResult[];
  next: RuleResult | null;
  computedAt: string;
};

export type ReadinessSummary = { eventId: string; headline: Headline; blocking: number; warnings: number };

/** The data the rules read. `null` = not readable for this person (or the read failed). */
export type ReadinessData = {
  event: EventRow;
  /** Row counts per counted section table (today's Dashboard check map). */
  counts: Record<string, number | null>;
  /** App membership: role and whether the member's profile has an email (null = not readable). */
  members: { role: string; hasEmail: boolean | null }[] | null;
  sessions: AgendaSession[] | null;
  speakers: { id: string; hasBio: boolean; hasPhoto: boolean }[] | null;
  interestRows: { question_key: string; question_type: string; option_key: string | null }[] | null;
  /** Planner counts: undefined = not loaded (lists), null = not available. */
  planner?: PlannerReadinessCounts | null;
  now: Date;
};

/** What a rule's check returns; `title` overrides the rule's title (e.g. "3 sessions without a speaker"). */
export type RuleCheck = {
  status: ResultStatus;
  count?: number;
  total?: number;
  recordIds?: string[];
  detail?: string;
  title?: string;
};

export type ReadinessRule = {
  id: string;
  area: Area;
  product: 'bendie' | 'planner' | 'both';
  title: string;
  why: string;
  fix: { section: string } | null;
  /** Severity can depend on the event (e.g. a module chosen or not). */
  severity: Severity | ((d: ReadinessData) => Severity);
  appliesWhen?: (d: ReadinessData) => boolean;
  check: (d: ReadinessData) => RuleCheck;
};
