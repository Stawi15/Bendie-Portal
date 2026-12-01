# Readiness Contract (034)

```ts
type Severity = 'blocking' | 'warning' | 'recommended' | 'optional' | 'info';
type Area = 'setup' | 'programme' | 'people' | 'logistics' | 'content';
type ResultStatus = 'done' | 'issue' | 'not_applicable' | 'not_available' | 'error';
type RuleResult = { id: string; area: Area; severity: Severity; title: string; why: string;
  fix: { section: string } | null; status: ResultStatus; count?: number; total?: number; recordIds?: string[]; detail?: string };
type Headline = 'not_ready' | 'ready_with_warnings' | 'ready';
type AreaSummary = { area: Area; blocking: number; warnings: number; recommendedDone: number; recommendedTotal: number };
type ReadinessReport = { eventId: string; headline: Headline; areas: AreaSummary[]; results: RuleResult[]; next: RuleResult | null; computedAt: string };
type ReadinessSummary = { eventId: string; headline: Headline; blocking: number; warnings: number };
```

## Endpoints

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/events/[eventId]/readiness` | — | `ReadinessReport`. 401 when not signed in; 404 when the event isn't visible |
| POST | `/api/readiness/summary` | `{ eventIds: string[] }` (1–200 uuids) | `{ summaries: ReadinessSummary[] }`; events the caller can't see are left out |

## Library

- `evaluateReadiness(data: ReadinessData): ReadinessReport` (pure).
- `loadEventReadinessData(client, eventId, { planner })` and `loadSummaryData(client, eventIds)` (caller's client).
- `summarize(report): ReadinessSummary`.
- `RULES`: the registry (the ids are stable; the Copilot will refer to them).

Rule ids in batch 1: `event.basics`, `attendees.has_access`, `attendees.email`, `programme.sessions`, `programme.overlaps`, `programme.speakers_on_sessions`, `speakers.profiles`, `content.emergency`, `content.<section>`, `networking.select_options`, `planner.provisioned`, `planner.participants`, `planner.flights`, `planner.hotels`, `planner.transport`, `planner.tasks`, `planner.checklist`, `planner.vendors`, `planner.production`, `event.app_timezone`, `visibility.public`.

Deferred (listed in the report docs, not evaluated): `planner.basics_drift`, `planner.identity_gaps`, `attendees.access_codes`.
