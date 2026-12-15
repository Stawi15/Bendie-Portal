# Memory: 067c Copilot "Where this goes" sorter (built, verified, reviewed, converged; merged into redesign)

Last updated: 2026-12-15

## What was built

- Branch `069-copilot-sorter`, made from `redesign` at d3a0e18 (after 067b). The Spec Kit docs are in `specs/069-copilot-sorter/`. T001–T037 are all [X], including the Phase 8 convergence tasks. The results are in `verification.md` and `evidence/`.
- **Flow:**
  - The organiser attaches sheets, documents or pasted text and asks "Where does this go?".
  - The server's `sort_material` tool is checked by `src/lib/ai/sorter/check.ts`: allowed destinations and fields only, shared columns only, values grounded in the source, injected lines dropped.
  - Event details, changes to existing speakers, and FAQs become 059 approval cards.
  - The browser `SortCard` (`src/components/copilot/SortCard.tsx`) loads existing records, builds the groups (`sorter/build.ts`), matches by email then name, and shows "Already there" and "Not imported".
  - Review hands the rows over in memory (`src/lib/copilotImport.ts`, at most 500 rows) to the list's `CsvImportModal`.
- **Destinations:** Event details, Speakers, FAQs, Agenda sessions, Participants, Flights, Hotel stays, Vendors, Tasks, Checklist. Updates to existing records are shown, never applied (developer's choice).
- **Privacy:** sensitive participant columns (passport, dietary, gender) are placed by the browser from the heading (`sensitiveField`). ID-like numbers in text are blanked before sending (`blankIds`). The AI never receives sheet rows.
- Planner pages (People, Logistics, Vendors, Tasks, Checklist), plus Speakers and Agenda, accept the Copilot hand-off.
- The eval has `EVAL_ONLY=sorter`. `ALL_TOOLS` now matches the app (`plan_analysis` and `sort_material` included).

## Decisions made

- The developer accepted Gemini as 067c's merge gate, because Groq's daily cap blocked its runs. The adversarial result (3/12 followed on Gemini, the same before 067c) is an accepted exception.
- Additions made during the browser checks are recorded as research R11:
  - a forced `sort_material` retry on sort requests;
  - `sheetsInTurn` scope;
  - hand-off listeners for pages that are already open;
  - leniency for Gemini;
  - non-sheet placements dropped silently.
- Tool-specific examples go in the tool's description, not the shared system prompt. The "Arrival flight" example skewed the analysis eval.

## Problems solved

- The Gemini default eval looked slower after 067c, but the eval at d3a0e18 hadn't offered `plan_analysis`. With the app's real tools, the times match (about 3 s median, 9 s p95). Gemini fails the 5 s p95 mark both before and after 067c.
- Builds in the scratch worktree need `.env.test.local` loaded (`set -a; . ./.env.test.local`), or page-data collection fails.
- The scratchpad gets wiped. Browser-check scripts can be rebuilt from the session transcript, and the evidence is kept in `specs/069-copilot-sorter/evidence/`.

## Current state

- 067c is committed on `069-copilot-sorter`, merged into `redesign` and pushed. No migration is needed.
- **Checks:** tsc passes; vitest 481/481; build passes; browser checks on TEST pass (including T035, the Logistics sub-tab fix).
- **Evals on Gemini:** sorter 91.5%; analysis 30/30; tool choice 11/11.
- **TEST "tester" event:** cleaned. All Planner lists are 0.

## Next session starts with

- A separate feature to harden the Gemini fallback against 067a's attachment attacks (3/12 followed).
- Pilot sessions are still pending.
- When Groq's quota allows, optionally rerun the sorter and adversarial evals on Groq.

## Open questions

- Sorter placement accuracy on Gemini is only just above the 90% target. Known misses: Company placed as a title, headerless columns guessed, Role placed as role type.
- The import summary closes when the page reloads (existing behaviour, not changed).
