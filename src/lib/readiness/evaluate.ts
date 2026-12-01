/**
 * Feature 034 — runs the readiness rules over a snapshot and builds the report:
 * headline (never a percentage), per-area counts and "What's next". A rule that
 * throws gives "Couldn't check" and never breaks the rest (FR-005).
 */
import { RULES } from './rules';
import { AREAS, type Severity, type ReadinessData, type ReadinessReport, type ReadinessRule, type ReadinessSummary, type RuleResult } from './types';

export function runRule(rule: ReadinessRule, d: ReadinessData): RuleResult | null {
  let applies = true;
  try {
    applies = rule.appliesWhen ? rule.appliesWhen(d) : true;
  } catch {
    applies = true;
  }
  if (!applies) return null;
  const severity: Severity = typeof rule.severity === 'function' ? safeSeverity(rule.severity, d) : rule.severity;
  const base = { id: rule.id, area: rule.area, severity, title: rule.title, why: rule.why, fix: rule.fix };
  try {
    const r = rule.check(d);
    return { ...base, ...r, title: r.title ?? rule.title };
  } catch {
    return { ...base, status: 'error', detail: 'Couldn’t check this right now.' };
  }
}

function safeSeverity(fn: (d: ReadinessData) => Severity, d: ReadinessData): Severity {
  try {
    return fn(d);
  } catch {
    return 'recommended';
  }
}

const isIssue = (r: RuleResult) => r.status === 'issue';

export function evaluateReadiness(d: ReadinessData, rules: ReadinessRule[] = RULES): ReadinessReport {
  const results = rules.map((rule) => runRule(rule, d)).filter((r): r is RuleResult => r !== null);
  const areas = AREAS.map((area) => {
    const inArea = results.filter((r) => r.area === area);
    const rec = inArea.filter((r) => r.severity === 'recommended' && (r.status === 'done' || r.status === 'issue'));
    return {
      area,
      blocking: inArea.filter((r) => r.severity === 'blocking' && isIssue(r)).length,
      warnings: inArea.filter((r) => r.severity === 'warning' && isIssue(r)).length,
      recommendedDone: rec.filter((r) => r.status === 'done').length,
      recommendedTotal: rec.length,
    };
  });
  const blocking = areas.reduce((n, a) => n + a.blocking, 0);
  const warnings = areas.reduce((n, a) => n + a.warnings, 0);
  const next =
    results.find((r) => r.severity === 'blocking' && isIssue(r)) ??
    results.find((r) => r.severity === 'warning' && isIssue(r)) ??
    results.find((r) => r.severity === 'recommended' && isIssue(r)) ??
    null;
  return {
    eventId: d.event.id,
    headline: blocking > 0 ? 'not_ready' : warnings > 0 ? 'ready_with_warnings' : 'ready',
    areas,
    results,
    next,
    computedAt: d.now.toISOString(),
  };
}

export function summarize(report: ReadinessReport): ReadinessSummary {
  return {
    eventId: report.eventId,
    headline: report.headline,
    blocking: report.areas.reduce((n, a) => n + a.blocking, 0),
    warnings: report.areas.reduce((n, a) => n + a.warnings, 0),
  };
}
