# Implementation Plan: Event Readiness Engine

**Branch**: `034-event-readiness` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Note**: Templates copied by hand (no PowerShell). Architect decisions confirmed by the developer 2026-12-01. Design source: `docs/bendie-revamp/23-event-readiness-architecture.md`.

## Summary

There is one deterministic rule registry, evaluated on the server as the signed-in user:

- **`src/lib/readiness/`:**
  - `types.ts`;
  - `sections.ts`, the per-section content checks, moved out of the Dashboard so v1 and readiness share one definition;
  - `rules.ts`, the first batch, as pure checks over a data snapshot;
  - `evaluate.ts`, which runs the checks and builds the report: headline, area counts, "What's next" and the "Couldn't check" isolation;
  - `load.ts`, the snapshot loaders, which take the caller's Supabase client: one for a single event and one batched for many events.
- **Planner coverage:** the counting in `/api/events/[eventId]/planner-readiness` moves into `src/lib/plannerReadinessCounts.ts`. The route returns exactly the same output, and the single-event readiness reuses it.
- **Routes:**
  - `GET /api/events/[eventId]/readiness` gives the full report;
  - `POST /api/readiness/summary` with `{ eventIds }` (at most 200) gives the headline and counts per event, covering the Bendie rules and Planner provisioning.

  Both run with the caller's cookie session: user key, RLS, no service role.
- **UI, v2 only:**
  - the `dashboard` route becomes a layout switch: `DashboardV1` is today's page, moved verbatim; `OverviewV2` shows the provisioning banner and `ReadinessPanel`;
  - in the organisation lists, `EventsOverviewPanel` shows a `ReadinessBadge` and the counts in v2. They come from `useReadinessSummary(eventIds)`, a single POST. v1 still shows "N of 8".

## Technical Context

**Stack**: Next.js 15.5 App Router, React 19, TypeScript, Tailwind (029 tokens), Supabase. No new dependency.

**Storage**: Supabase Bendie, read only:
- `events`, `event_members` (user_id, role), `profiles` (email, through the members' foreign key);
- `agenda_sessions` with its speaker links, `facilitators` (bio, avatar_url);
- `emergency_contacts`, `event_interest_options`, and the counted section tables from today's Dashboard.

Planner is read through `plannerModuleAccess` and the `planner*` list functions, as today. **No schema, RLS or function change.**

**Testing**:
- vitest: rules, evaluate (headline, area counts, What's next, isolation, "Not available"), `sections` parity with today's Dashboard check map, and Planner counts parity.
- A browser script on v2: the Overview for the Summit and Tester events; the seeded issues; fix links; the organisation lists against the Overview headlines; three roles.
- A comparison script: today's Dashboard's required and recommended "has content" against the report, for each test event.
- The walk-through, to show v1 unchanged.
- tsc, lint, build.

**Performance**:
- The single-event report makes about 20 head counts plus 4 small reads (sessions with links, facilitators, members with emails, interest options) in parallel, and Planner counts only for Planner events.
- The summary makes one query per table using `.in('event_id', ids)`: about 12 queries for the whole list.

**Constraints**:
- v1 is unchanged (SC-006);
- the overlap rule calls `findConflicts` from `agenda.ts` (FR-014);
- no personal data in reports (FR-012).

## Constitution Check (v2.0.0)

| Principle | Check | Result |
|---|---|---|
| I Brownfield | v1 Dashboard moved verbatim (only its check map is imported from `readiness/sections.ts`); v1 lists unchanged; the planner-readiness route keeps its output | ✅ |
| II Architecture | Domain module `src/lib/readiness/*` with the client passed in; routes follow the existing cookie-session pattern; reuses `agenda.findConflicts`, `eventModules`, `plannerModuleAccess` | ✅ |
| III DB safety | Read only; no schema change | ✅ |
| IV Security | Caller's RLS; counts and ids only; no service role | ✅ |
| V UI consistency | StatusBadge variants (icon + text); 029 tokens; v2 only | ✅ |
| VI Scope | Deferred rules listed; no dots, AI, publish gate | ✅ |
| VII Docs | `ui-registry.md`, `progress-tracker.md`, contract | ✅ |
| VIII Verification | Unit, comparison, browser, walk-through, build; `/review` | ✅ planned |
| IX Workflow | architect → specify → plan → tasks → analyze → implement → imprint → review → converge | ✅ |

**Gate: PASS.**

## Project Structure

```text
src/lib/readiness/{types,sections,rules,evaluate,load}.ts (+ readiness.test.ts)
src/lib/plannerReadinessCounts.ts                       # moved from the planner-readiness route
src/app/api/events/[eventId]/readiness/route.ts         # GET full report
src/app/api/readiness/summary/route.ts                  # POST { eventIds } → summaries
src/app/api/events/[eventId]/planner-readiness/route.ts # uses plannerReadinessCounts (same output)
src/app/portal/events/[eventId]/dashboard/page.tsx      # layout switch
src/components/overview/DashboardV1.tsx                 # today's page, verbatim
src/components/overview/OverviewV2.tsx                  # banner + ReadinessPanel
src/components/readiness/{ReadinessPanel,ReadinessBadge}.tsx
src/lib/useReadinessSummary.ts                          # one POST for a list
src/components/portal/EventsOverviewPanel.tsx           # v2: badge + counts; v1 unchanged
```

## Complexity Tracking

| Deviation | Why | Simpler alternative rejected |
|---|---|---|
| A batched summary route next to the single-event route | The lists must not make one request per event (SC-004) | Calling the single route per row: N requests, plus the Planner chain each time |
| The Planner counting moved into a lib | So the planner-readiness route and readiness use one counting rule | Copying the arithmetic would give two answers again |
