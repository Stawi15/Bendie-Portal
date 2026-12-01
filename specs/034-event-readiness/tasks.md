# Tasks: Event Readiness Engine

**Input**: spec.md, plan.md, research.md, contracts/readiness-contract.md.

## Phase 1: Foundation
- [X] T001 `src/lib/readiness/types.ts` and `sections.ts` (move `SECTION_CHECKS`, `COUNTED_TABLES`, `GLOBAL_CAPABLE_TABLES`, `ALWAYS_RECOMMENDED` from the Dashboard unchanged) — FR-004, R3
- [X] T002 `src/lib/readiness/rules.ts` batch 1 (FR-006) and `evaluate.ts` (headline, areas, What's next, error isolation, not available) — FR-001–FR-005
- [X] T003 [P] `src/lib/plannerReadinessCounts.ts` extracted from the planner-readiness route; the route uses it with the same output — R8
- [X] T004 `src/lib/readiness/load.ts`: `loadEventReadinessData`, `loadSummaryData` (caller's client, per-part null on refusal) — FR-003, R2
- [X] T005 [P] `src/lib/readiness/readiness.test.ts`: every rule, headline rules, area counts, What's next order, error isolation, not available, summary grouping

## Phase 2: Routes
- [X] T006 `GET /api/events/[eventId]/readiness` and `POST /api/readiness/summary` (cookie session, RLS, limits, no personal data) — FR-003, FR-009, FR-010, FR-012

## Phase 3: v1 unchanged
- [X] T007 Dashboard route → layout switch; `DashboardV1` = today's page verbatim, importing the check map from `readiness/sections.ts` — FR-011

## Phase 4: v2 UI
- [X] T008 `ReadinessBadge` + `ReadinessPanel` (headline, area counts, issues by severity with why and fix links, done with evidence, collapsed optional, What's next, loading/error) and `OverviewV2` (provisioning banner + panel) — FR-008, FR-015
- [X] T009 `useReadinessSummary` + v2 lists in `EventsOverviewPanel` (badge + counts; v1 keeps "N of 8") — FR-009, FR-011

## Phase 5: Verify and finish
- [X] T010 tsc, lint, vitest, build
- [X] T011 Comparison against today's Dashboard on every test event; seeded issues; three roles; Overview vs list headlines; fix links; 390 px — SC-001–SC-005, SC-007
- [X] T012 Walk-through v1 unchanged and v2 same access — SC-006
- [X] T013 Docs: ui-registry (/imprint), progress tracker, verification.md
- [X] T014 /review, converge, merge to `redesign`
