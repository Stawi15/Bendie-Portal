# Implementation Plan: 067c Copilot "Where this goes" sorter

**Branch**: `069-copilot-sorter` | **Date**: 2026-12-14 | **Spec**: [spec.md](spec.md)

**Input**: the feature specification at `specs/069-copilot-sorter/spec.md`, together with:
- the architect blueprint confirmed on 2026-12-10 (the 067c part);
- the 067c changes the developer confirmed on 2026-12-14 (matched rows are shown and not applied; the core set of lists);
- 067a and 067b as merged into `redesign` (`d3a0e18`).

## Summary

The Copilot gets one new tool, `sort_material`.
- **Sheets:** the model places columns by name only.
- **Document and pasted text:** the model copies values into allowed destination fields.
- **Unplaceable material:** the model lists it.

The server checks the call. It keeps only allowed destinations and fields and shared columns, and drops any value not found in the source. It turns event details, existing-speaker profile changes and FAQs into the existing **approval cards** (059). Then the turn ends.

The browser builds the rows for each destination from the whole sheet, including sensitive participant fields, which it places by heading. It matches the rows against the event's records and shows the **"Where this goes" card**. Each group's Review opens the approval card, or the existing **import preview** pre-filled through `CsvImportModal`'s existing `takeCopilotRows` path. Rows are passed in browser memory only. Nothing is saved until the organiser approves or imports.

## Technical Context

- **Language/Version**: TypeScript 5, Next.js 15 App Router, React 19.
- **Primary Dependencies**: none new. Reuses:
  - the Copilot route, orchestrator, prompt and tools, and the proposals (059: builders, `propose`, `ProposalCard`);
  - 067a: attachments, `guardText`, `classifyHeading`, per-person limits;
  - 067b: the catalog, `loadPlanSources`, `normEmail` and `normName`, and the early-return and written-plan handling;
  - `CsvImportModal` (`takeCopilotRows`);
  - 055 grounding (`dateFound`) and 059 grounding (`groundedShare`).
- **Storage**: none. No migration. Usage reuses `ai_action_log.tools`.
- **Testing**:
  - Vitest for the pure modules: check, build, match, blanking, sensitive placement and the destinations registry;
  - `copilot.eval.ts`, new `sorter` mode, as the merge gate together with `analysis` and `adversarial`;
  - Playwright checks on TEST (the quickstart).
- **Target Platform**: Vercel (Node routes), modern desktop browsers.
- **Performance Goals**: the card for a 1,000-row sheet appears within 5 s of the model's reply, including loading the existing lists. Building and matching take 300 ms or less for 5,000 rows.
- **Constraints**:
  - no sheet rows sent to the AI (FR-012);
  - sensitive fields are never offered to the AI (FR-013);
  - ID blanking when attachments are read, before the AI (FR-013);
  - one request per sort (FR-016);
  - no new ability to save (FR-011);
  - hand-off rows live in memory only (FR-008).
- **Scale/Scope**:
  - 5 pure modules;
  - 1 hand-off module and 1 card component;
  - edits to the route, orchestrator, prompt, tools, shared types and Provider/Drawer;
  - 1 optional prop on `CsvImportModal`, plus hand-off wiring on 7 pages;
  - Planner import column lists moved to a shared module.

## Constitution Check

| Principle | Status |
|---|---|
| I Brownfield | Reuses the existing tool loop, approval cards, import previews (`takeCopilotRows`), list loaders, matching and limits. No second saving path, no new route. |
| II Boundaries | Checking is pure and runs on the server. Lists are loaded in the browser with the organiser's own access. The Planner import column lists move into `src/lib/planner/importColumns.ts`, because the sorter and the pages both need them (shared logic). No service role is added. |
| III Database | No schema change; `database.ts` unchanged. |
| IV Security | Allow-listed destinations and fields; values grounded in the source; sensitive fields never offered; ID blanking; injection text stays data; no rows to the AI; no save ability; hand-off in memory only. |
| V UI | `SortCard` uses registry patterns: the `AnalysisAnswer` layout, `StatusBadge` with icon and label, tokens and the focus ring. Pre-filled previews are the existing modal. `/imprint` after. |
| VI Scope | No updates to existing records, no ground transport, Planner agenda, run of show, expo or attendee accounts; no cross-event work. |
| VIII Verification | Unit tests, the eval gate (three modes) and browser checks on TEST. |

No violations.

**Flags (no conflict, recorded for review):**
- **Proposal grounding** (research R4): for `sort_material` only, approval-card text may quote this turn's shared document text, as well as the organiser's messages. The document was supplied by the organiser and is cleaned first.
- **ID blanking** (research R6) applies to every Copilot attachment, not just sorting: a small, safer change to 067a.
- **Speaker updates from sheets** are not turned into approval cards. That would send row values to the server. They show as "Already there" with their differences.

## Design

### 1. Shared columns (no behaviour change)

- `src/lib/planner/importColumns.ts` takes the import column lists and their sample rows, moved verbatim from the planner-people, planner-logistics (flights, hotels), planner-vendors, planner-tasks and planner-checklist pages. The pages import them from there.

### 2. Pure modules (`src/lib/ai/sorter/`, unit-tested)

- `destinations.ts`: the registry (data-model table). Also:
  - `destinationsFor({ planner })`;
  - `destinationPrompt(list)`, the compact text for the system prompt;
  - `FIXED_CHOICES`.
- `check.ts`:
  - `checkSort(args, { catalog, planner, source, speakers })` → `CheckedSort` (data-model rules);
  - `sortUsageName`;
  - `writtenSort` and `withoutWrittenSort` (as 067b).
- `build.ts`: `buildSortGroups({ payload, sheets, sensitiveCells, existing, proposals })` → `SortGroup[]`, in FR-002 order. It builds the rows, adds `participant` for flights and hotels, places sensitive cells, drops rows missing a required field (counted), and calls `match`.
- `match.ts`: `matchGroup(destination, rows, existing)` → new, already there (with differences) or unclear (R7).
- `sensitivePlacement.ts`: `sensitiveField(heading)` → `passport`, `dietaryRequirements`, `gender` or `null` (R8).
- `attachmentGuard.ts` (extended): `blankIds(text)` → `{ text, count }` (R6).

### 3. Server

- `prompt.ts`:
  - **Tool:** the `sort_material` definition (contract).
  - **When to use it:** when the organiser asks where material goes, or asks to add, file or sort it.
  - **Placing:** place sheet columns by name; copy text values exactly; never invent values.
  - **Not placed:** list anything that can't be placed.
  - **Sensitive data:** never place it.
  - **Destinations:** the destination list comes from `destinationPrompt`.
- `tools.ts`, the `sort_material` case: calls `checkSort`, then proposals through the existing builders and `propose()` for the allowed kinds, then `cannot` for the rest. The source is extended for this case (R4).
- `orchestrator.ts`:
  - offers `sort_material`;
  - **early return** with `sort` when the check passes;
  - handles a written-out sort as with `writtenPlan`;
  - strips `[sorted: …]` history lines.
- `shared.ts`: `CopilotReply.sort?: SortPayload`.
- `copilot/route.ts`: accepts `blankedIds` (a number from 0 to 999) and passes this turn's shared document text to the orchestrator's sort source.

### 4. Browser

- **Attachment reading** (067a, server: `documentText.ts`, used by the Copilot attachments route) calls `blankIds` after `guardText` and returns `blankedIds`. The browser keeps the count on the attachment and sends it with the request.
- `CopilotProvider.tsx`:
  - the sheet entries gain `sensitiveCells` (R8);
  - `sort` is stored on the message, with the group states for the conversation;
  - it subscribes to `copilotImport` `markDone`;
  - everything is cleared with the conversation.
- `src/components/copilot/SortCard.tsx` (new):
  - loads the existing records for the destinations present: `loadPlanSources`, plus the new checklist loader in `load.ts`;
  - runs `buildSortGroups`.
  - **States:**
    - building ("Sorting…" skeleton);
    - error: the cause and what to do;
    - empty: "Nothing here could be placed", with the Not imported list;
    - result: the groups, Not imported, notes, and the 067a warning (already shown by the attachment chips).
  - **Review:** `handOff` and navigate, or scroll to the approval card.
- `src/lib/copilotImport.ts` (new): `handOff`, `useCopilotImport`, `markDone`, `clearHandOffs`.
- `CsvImportModal.tsx`: the optional `copilotRows` prop. When the modal opens with it, it calls `takeCopilotRows` with `origin: 'copilot'` and a note: "From Copilot: N rows from <file>. Check them before importing."
- **Pages** (see contract): open their import modal from `useCopilotImport`, and call `done()` from `onImported`.

### 5. Evaluation (merge gate)

- `src/lib/ai/sorter/fixtures.ts` holds the synthetic sheet catalogs and texts, with their expected destinations.
- `copilot.eval.ts` gains the `sorter` mode. Pass marks:
  - placement accuracy of 90% or more;
  - 100% grounding of the values offered;
  - 100% of the refusal and neutralisation cases.

## Project Structure

### Documentation (this feature)

```text
specs/069-copilot-sorter/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md
├── contracts/copilot-sorter.md
├── checklists/requirements.md
└── tasks.md (next step)
```

### Source Code

```text
src/lib/planner/importColumns.ts                                          new (moved lists)
src/lib/ai/sorter/destinations.ts, check.ts, build.ts, match.ts, sensitivePlacement.ts, fixtures.ts (+ sorter.test.ts)   new, pure
src/lib/ai/attachmentGuard.ts                                             extended (blankIds)
src/lib/ai/analysis/load.ts                                               extended (checklist loader)
src/lib/copilotImport.ts                                                  new, browser
src/lib/ai/prompt.ts, orchestrator.ts, tools.ts, shared.ts, copilot.eval.ts   extended
src/app/api/events/[eventId]/copilot/route.ts                            extended
src/components/copilot/SortCard.tsx                                       new
src/components/copilot/CopilotProvider.tsx, CopilotDrawer.tsx, (attachment prep)   extended
src/components/portal/CsvImportModal.tsx                                  copilotRows prop
src/components/speakers/SpeakersPageV2.tsx, src/components/agenda/AgendaPageV2.tsx,
src/app/portal/events/[eventId]/planner-{people,logistics,vendors,tasks,checklist}/page.tsx   hand-off wiring
```

## Complexity Tracking

None.
