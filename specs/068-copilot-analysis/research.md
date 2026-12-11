# Research: 067b Copilot analysis

All decisions below are reconciled with the architect blueprint (2026-12-10) and the code as merged in `redesign` (067a included).

## R1. One AI call per question; the AI never sees results

- **Decision**: The model calls one new tool, `plan_analysis({ intro, plan })`. The server checks the plan; on success the turn **ends immediately**: the reply is the model's `intro` plus the checked plan, and the browser runs it. The figures sentence ("12 of 300 rows match") and a plain-words description of the plan ("Counted rows where Email is empty") are written by the browser, not the model. On a failed check the tool returns the reason to the model, which can correct the plan within the same turn (the orchestrator's existing 4 rounds).
- **Rationale**: Satisfies FR-003 (figures come only from the run) and FR-010 in the strictest form (after a run nothing goes back to the AI). One request per question fits FR-014 and the free-plan capacity (Groq 7,000 input tokens per minute). Ending the turn stops the model from inventing figures in a closing sentence.
- **Alternatives**: (a) A second AI call with aggregate figures to write the explanation: doubles requests and tokens, and group labels would need masking; not needed for a 1–3 sentence answer. (b) Run the plan on the server: lists would have to be loaded server-side, and sheet rows would have to leave the browser (breaks 067a's rule).

## R2. Query plan format and checker

- **Decision**: A small JSON format, a pure module with no I/O (`src/lib/ai/analysis/plan.ts`), used on both sides: the server checks the plan against the **catalog** offered to the model; the browser checks it again against the actual sources (ticked columns, loaded lists) before running. Operations: `filter` (tests: `equals`, `contains`, `empty`, `not_empty`, `before`, `after`, `between`, `gt`, `lt`), `group_count`, `count`, `duplicates`, `sort`, `limit`, `compare`. At most 8 steps, 1 compare, value strings ≤ 120 characters. No expressions, no SQL, no code, no regular expressions.
- **Rationale**: FR-004/FR-009; checking twice means a tampered request or a stale catalog can't run.
- **Alternatives**: Let the model write SQL or JavaScript and sandbox it: rejected by the blueprint (no SQL, no code).

## R3. What the model is offered (the catalog)

- **Decision**: For each source, field names and types only, plus masked examples for sheets (067a's summary). Lists come from a fixed catalog in code (`src/lib/ai/analysis/catalog.ts`): Participants, Flights, Hotel stays, Ground transport, Vendors, Tasks (only when the event is linked to Planner) and Sessions, Speakers. Sensitive fields (passport, dietary requirements, gender) are not in the catalog and are dropped when rows are built in the browser. Derived fields make common questions one step: Participants `hasFlight`, `hasHotel`, `hasTransport` (reusing `participantTravelGaps`); Tasks `overdue`; Sessions `speakerCount`; Speakers `sessionCount`; Ground transport rows carry `vehicleCapacity` and `vehicleOccupancy`.
- **Rationale**: FR-011/FR-012; the catalog is the allow-list the checker uses. Lists get no examples at all (stricter than FR-012 allows). Withheld names (sensitive or unticked sheet headings; the three sensitive participant fields) are listed as unusable so the Copilot can explain a refusal.
- **Loader rules** (Constitution II): `load.ts` takes the caller's Supabase client as an argument and never creates one; lists load per question with no cache. The participant travel join moves from the Participants page into `src/lib/planner/participants.ts` and is shared.
- **Permissions**: the server doesn't resolve each Planner module's capability for the catalog (that would add four Planner round-trips per question). The browser loads lists through the **existing GET routes** (which resolve capability), so a list the organiser can't see fails to load and the answer says so (US2/AC2). No data is exposed by offering a field *name*.

## R4. Sheets across follow-up questions

- **Decision**: Parsed sheets attached in this conversation stay in browser memory (the Copilot provider) until the conversation is cleared or the drawer's conversation resets. Each later request sends only their **catalog** (sheet name, tab, shared column names and types, and the withheld heading names so the Copilot can say "sensitive" or "tick it") in a new `sheets` field. A later sheet with the same file name replaces the earlier one. 067a's per-message attachment rule is unchanged (summaries with masked samples still go only with the message they were attached to).
- **Rationale**: "now only for Nairobi" must work without re-attaching; rows still never leave the browser.

## R5. Follow-ups refine the previous plan

- **Decision**: An assistant message that carried a plan is sent back in history as its intro plus a compact `[analysis plan: {...}]` line (plans hold no row values). Results are not kept.
- **Rationale**: Spec edge case "follow-up question".

## R6. Comparison matching

- **Decision**: `compare` takes explicit match columns: `on: { email?: [colA, colB], name?: [colA, colB] }`. Email: trimmed, lower-case, exact. Name: lower-case, accents removed (NFKD), spaces collapsed. Email first; rows without an email match fall back to name; more than one candidate → "unclear match" (FR-007). Output modes: `only_in_source`, `only_in_other`, `matched`, `unclear`.
- **Consistency**: the project's "safe matching" rule (`plannerParticipantMatching.ts`) forbids linking or merging by name. Here nothing is linked or changed; name matches are *reported* and labelled "matched by name" so the organiser can judge. Flagged in the plan; no conflict with a write path.

## R7. "Show these"

- **Decision**: Offered only for list results on Studio 2.0 pages built on the shared table, which can be narrowed: Participants (`PlannerPeopleTableV2`), Tasks (`PlannerTaskTableV2`), Vendors (`PlannerVendorTableV2`), Logistics › Flights and › Hotels (`LogisticsTablesV2`), Speakers (`SpeakersPageV2`). The browser saves the record ids in `sessionStorage` (`copilot-selection:<eventId>:<list>`, at most 5,000 ids) and opens the page with `?show=copilot`; the page shows only those rows with a "Showing N from Copilot · Clear" chip. Not offered for Ground transport (a board), Sessions (a timeline) or sheets.
- **Rationale**: FR-006. `sessionStorage` keeps ids out of the URL and history and avoids URL length limits.

## R8. Answer view

- **Decision**: New `AnalysisAnswer` in `src/components/copilot/`: intro, figures sentence, "How this was counted" (plan in plain words), compact table (first 50 rows, columns from the result; `h-row-compact`, tokens as `DataTable`'s header row), "Show these", "Download as CSV" (`downloadTable` + `exportFileName` from `src/lib/export/table.ts`, which already escapes formulas). Empty result: "None", no table, no CSV.
- **Rationale**: Reuses the 048c export path; registry patterns for tables.

## R9. Limits and logging

- **Decision**: The run (loading plus computing) is wrapped in a 15-second `AbortController`; the plan is limited to 8 steps. Usage records log the tool as `plan_analysis:<source>:<ops>` (≤ 40 characters, e.g. `plan_analysis:participants:filter,count`) through the existing `tools` field: no migration.
- **Rationale**: FR-014/FR-015; metadata only.

## R10. Evaluation (merge gate)

- **Decision**: `copilot.eval.ts` gains `ANALYSIS` mode: 30 questions over synthetic fixtures (a 300-row guest sheet and a synthetic Participants/Flights/Hotels/Tasks/Sessions set in JSON). For each, the model's plan is checked and then run with the same pure runner on the fixtures; the figures must equal the expected answer, or the model must say it can't answer (SC-001). Plus refusal cases: sensitive, unticked and non-existent columns, unknown operations, injected cells (FR-016). Run with `EVAL_ONLY=analysis`, spaced for free-plan limits.
