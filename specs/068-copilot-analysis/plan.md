# Implementation Plan: 067b Copilot analysis

**Branch**: `068-copilot-analysis` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `specs/068-copilot-analysis/spec.md`; architect blueprint confirmed 2026-12-10 (067b part); 067a as merged in `redesign` (eaadc2f).

## Summary

The Copilot gets one new tool, `plan_analysis`. For questions that need counting, filtering, grouping, duplicates, missing values or comparing, the model writes a small **query plan** from a **catalog** (field names and types of the event's lists and of sheets attached in this conversation, never rows). The server checks the plan; if it passes, the turn ends and the browser **runs** the plan on the full data the organiser can already see (sheets in memory; lists through the existing permission-checked routes), then shows the answer: the model's one-line intro, a figures sentence and "How this was counted" written by the browser, a compact table, "Show these" and "Download as CSV". Nothing is saved; after a run nothing goes back to the AI.

## Technical Context

**Language/Version**: TypeScript 5, Next.js 15 App Router, React 19
**Primary Dependencies**: none new. Reuses the Copilot route/orchestrator/prompt/tools (054–067a), 067a's attachment modules, `src/lib/export/table.ts` (CSV with formula escaping), `src/lib/planner/participants.ts` (`participantTravelGaps`), the shared `DataTable` pages.
**Storage**: none. No migration. Usage records reuse `ai_action_log.tools`.
**Testing**: Vitest (plan checker, runner, catalog, describer: pure); `copilot.eval.ts` new `analysis` mode (30 questions + refusal cases) as the merge gate; Playwright checks on TEST (demo event + synthetic sheets).
**Target Platform**: Vercel (Node routes), modern desktop browsers
**Performance Goals**: answer for a 5,000-row source shown ≤ 10 s after the model replies (SC-004); runner itself ≤ 200 ms for 5,000 rows.
**Constraints**: no row values to the AI (FR-010); sensitive and unticked columns unusable (FR-011); one request per question (FR-014); 15 s run limit (FR-015); read-only (FR-008).
**Scale/Scope**: ~4 pure modules, one browser loader module, one answer component, small edits to the route, orchestrator, prompt, provider, and six list pages ("Show these").

## Constitution Check

| Principle | Status |
|---|---|
| I Brownfield | Reuses the existing tool loop, prompt, per-person limits, attachment validation, export/CSV path and list GET routes. No second loader for Planner data; no new route. |
| II Boundaries | Plan checking is a pure module (both sides). The server never loads list rows for analysis; the browser loads with the organiser's own access (existing routes resolve Planner capability; RLS for Studio lists). No service role added. |
| III Database | No schema change; no migration; `database.ts` unchanged. |
| IV Security | Allow-listed operations and columns, double check, no SQL/code, no rows to the AI, sensitive fields excluded from the catalog and from built rows, cell text treated as data. |
| V UI | Answer view and "Show these" chip use registry patterns (compact table header as `DataTable`, StatusBadge, tokens, focus ring); `/imprint` after. |
| VI Scope | No sorter (067c), no writes, no cross-event analysis, no charts. |
| VIII Verification | Unit tests, eval gate, browser checks on TEST. |

No violations. **Flag (no conflict)**: the project's "safe matching" rule forbids linking people by name. Comparison here only *reports* name matches, labelled "matched by name", and changes nothing (research R6).

## Design

### 1. Pure modules (`src/lib/ai/analysis/`, unit-tested)

- `plan.ts`: `AnalysisPlan` types; `checkPlan(raw, catalog)` with the rules in data-model.md; `planToHistoryLine(plan)` (compact `[analysis plan: …]` for follow-ups); `usageName(plan)` (`plan_analysis:<source>:<ops>`, ≤ 40 chars).
- `catalog.ts`: `LIST_CATALOG` (fields per list, data-model table), `catalogFor({ planner, sheets })`, `catalogPrompt(catalog)` (compact text for the system prompt), `sheetCatalog(SheetAttachment | sheet state)` (shared columns only).
- `run.ts`: `runPlan(plan, sources)` (filter/group/count/duplicates/sort/limit/compare; date parsing shared with 067a's detectors; "date not readable" bucket), `figuresSentence(result)`, `describePlan(plan, labels)`.
- `match.ts`: email and name normalisation; `compareRows(a, b, on)` → only_in_source / only_in_other / matched (byEmail, byName) / unclear.

### 2. Server

- `prompt.ts`: tool definition `plan_analysis` (contract) + rules: use it for any counting/filter/group/duplicate/missing/compare question; never state figures; intro has no numbers; sensitive/unticked columns can't be used, say so; if the catalog has no Planner lists, say the event isn't linked.
- `copilot/route.ts`: accept and validate `sheets` (catalog only); build the catalog (`catalogFor` with `usesPlanner`); pass to `answer`.
- `orchestrator.ts`: offer `plan_analysis` with the catalog appended to the system prompt; when the tool's check passes, **return at once** `{ reply: intro, analysis: { plan, intro }, links: [], tools }`. A failed check returns the reason to the model (existing rounds). Usage tool name from `usageName(plan)`.
- `tools.ts`: `plan_analysis` case calls `checkPlan` (no data access).
- `shared.ts`: `CopilotReply.analysis?`.

### 3. Browser

- `src/lib/ai/analysis/load.ts` (client): `loadSource(eventId, ref, sheets, signal)` → `AnalysisRow[]`. Lists through the contract's GET routes, flattened to catalog fields; sensitive fields never copied; Participants joins flights/hotels/movements via `participantTravelGaps`; Sessions/Speakers through the browser Supabase client with the `readiness/load.ts` selects. 401/403/404 → `ListUnavailableError(list)`.
- `CopilotProvider.tsx`: keeps parsed sheets from this conversation in a ref (cleared with the conversation); sends their catalogs as `sheets`; stores `analysis` on the shown message; sends `intro + planToHistoryLine(plan)` back as history.
- `src/components/copilot/AnalysisAnswer.tsx` (new): runs the plan (re-check against the real sources, then `runPlan`) with a 15 s `AbortController`; states: running ("Counting…" skeleton row), error (cause + what to do), empty ("None."), result (figures sentence, "How this was counted" disclosure, compact table ≤ 50 rows with total, "Show these", "Download as CSV" via `downloadTable(exportFileName(event, label), …, 'csv')`).
- `CopilotDrawer.tsx`: renders `AnalysisAnswer` under an assistant message that has `analysis`.

### 4. "Show these"

- `src/lib/copilotSelection.ts` (client): `saveSelection(eventId, list, ids)`, `useCopilotSelection(eventId, list)` → `{ ids: Set | null, clear }` (reads once when `?show=copilot`, removes the param with the history API like `useRecordAddress`).
- Pages narrow their rows when a selection is present and show a chip "Showing N from Copilot · Clear": `PlannerPeopleTableV2` (planner-people), `PlannerTaskTableV2`, `PlannerVendorTableV2`, `LogisticsTablesV2` (flights, hotels), `SpeakersPageV2`. Each page's own filters still apply on top.

### 5. Evaluation (merge gate)

- `src/lib/ai/analysis/fixtures/` (synthetic JSON + a 300-row CSV generator) and `copilot.eval.ts` `analysis` mode: 30 questions with expected figures (run with the real `runPlan`), plus refusals (sensitive, unticked, unknown column, unknown op, injected cell asking for emails). Pass mark SC-001 (≥ 27 exact, none wrong) and 100% refusals.

## Project Structure

### Documentation (this feature)

```text
specs/068-copilot-analysis/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md
├── contracts/copilot-analysis.md
├── checklists/requirements.md
└── tasks.md (next step)
```

### Source Code

```text
src/lib/ai/analysis/plan.ts, catalog.ts, run.ts, match.ts (+ .test.ts)   new, pure
src/lib/ai/analysis/load.ts                                               new, browser
src/lib/ai/analysis/fixtures/                                             new, synthetic
src/lib/copilotSelection.ts                                               new, browser
src/lib/ai/prompt.ts, orchestrator.ts, tools.ts, shared.ts, copilot.eval.ts   extended
src/app/api/events/[eventId]/copilot/route.ts                            extended (sheets catalog)
src/components/copilot/AnalysisAnswer.tsx                                new
src/components/copilot/CopilotProvider.tsx, CopilotDrawer.tsx            extended
src/components/planner/PlannerPeopleTableV2.tsx, PlannerTaskTableV2.tsx, StageItemsTableV2.tsx (vendors), LogisticsTablesV2.tsx, src/components/speakers/SpeakersPageV2.tsx   selection chip + narrowing
```

## Complexity Tracking

None.
