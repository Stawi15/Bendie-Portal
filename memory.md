# Memory: 067b Copilot analysis (built, verified, pushed on its own branch, not merged)

Last updated: 2026-12-14

## What was built

- Branch `068-copilot-analysis` (made from `redesign` after 067a was merged as `eaadc2f`). Spec Kit docs are in `specs/068-copilot-analysis/`: T001–T030 are all [X], and the results are in `verification.md` and `evidence/`.
- **Analysis answers:** for counting, filtering, grouping, duplicates, missing values and compare questions, the model calls `plan_analysis` with a plan. It never sees rows and never computes figures.
  - The server checks the plan (`src/lib/ai/analysis/plan.ts`) against a catalog of field names and types (`catalog.ts`; sensitive fields are withheld).
  - The browser checks the plan again, loads the sources (`load.ts`) and counts (`run.ts`, `match.ts`). The figures sentence and "How this was counted" are written by code.
- **UI:**
  - `src/components/copilot/AnalysisAnswer.tsx` shows the answer under the reply: table (first 50 rows), "Show these", "Download as CSV".
  - `CopilotSelectionChip.tsx` adds "Showing N from Copilot · Clear" to Participants, Tasks, Vendors, Flights, Hotels and Speakers. Ids pass through `src/lib/copilotSelection.ts` (sessionStorage, read once).
- **Sheets:** sheets attached in a conversation stay in browser memory (Provider ref, 3 kept). Only their catalogs are sent, as `sheets` on each request.
- **Shared travel join:** `buildParticipantLogistics` / `fetchLogisticsLists` in `src/lib/planner/participants.ts`, now used by the planner-people page and the loader.
- **Eval:** `EVAL_ONLY=analysis npm run eval:copilot` runs 30 reference questions and 6 refusals on the synthetic data in `src/lib/ai/analysis/fixtures.ts`. When `EVAL_ONLY=analysis` is set, the main eval is skipped.

## Decisions made

- One AI call per question. A passing plan returns at once, and nothing goes back to the AI. The intro is replaced if it states a number that isn't in the question (`safeIntro` in `plan.ts`).
- No migration. Usage records the tool as `plan_analysis:<source>:<ops>`.
- `compare` is terminal, like count, group and duplicates (only sort and limit may follow it).
- The eval grades compare answers by the records found, not by which side the comparison started from.
- (2026-12-14) Earlier plans are no longer left in the chat history. The orchestrator strips the "[analysis plan: …]" lines from past replies and lists the re-checked plans in the system prompt instead. A plan the model writes as text is checked and run as if it had called `plan_analysis` (`writtenPlan` in `plan.ts`).
- (2026-12-14) Prompt rule: always call `plan_analysis`, even when a sheet summary seems to answer the question.
- (2026-12-14) A count that comes after a filter keeps its rows, so it shows a table and "Show these".

## Problems solved

- `safeIntro` had to live in pure `plan.ts`. The orchestrator is server-only, so tests can't import it.
- Running the eval and the browser checks together exhausts Groq's per-minute tokens. Space Copilot questions about 65 s apart in browser scripts.
- The Groq follow-ups failing (`tool_use_failed`, long hangs) were caused by the model copying the plan lines from history. Fixed as described above.
- Planner task assignee field is `profileId`. A test user who is only event staff needs an `organization_members` row (role `member`), or they land on `/portal/no-access`.
- macOS temp clean-up can wipe the scratch worktree and venv. Recreate with `git worktree prune` + `git worktree add --detach`, copy the TEST env files, `npm ci`.
- Supabase sign-in hangs ("Signing in…") after many test logins in a short time. Wait a while and retry.

## Current state

- **Verified:**
  - tsc, 439 unit tests, lint and build pass;
  - the analysis eval scores 29/30 exact and 0 wrong after the grading fix, with 6/6 refusals;
  - browser checks on TEST pass.
- **Planner lists checked in the browser on 2026-12-14** on the Planner-linked TEST event "tester", with ZZ067b data seeded and then removed: 16/16 pass (`evidence/browser-checks-planner.json`). The no-Planner-access account check passes too (`evidence/browser-checks-no-access.json`); the account was deleted afterwards.
- Eval re-run 2026-12-14: 29/30 exact, 0 wrong, 6/6 refusals.
- The fixes from 2026-12-14 are not committed yet (see Decisions).
- **OpenAI credit is exhausted**, so it's no longer a working fallback. Gemini often returns 503.
- Existing issue, not part of 067b: the Copilot chain's 60 s deadline isn't enforced when providers fail (132–250 s seen). Flagged only.
- The scratch server on :3450 may still be running from the worktree.

## Next session starts with

- The developer reviews and merges `068-copilot-analysis` into `redesign`.
- Commit (and, when asked, push) the 2026-12-14 fixes on `068-copilot-analysis`. Optionally top up the OpenAI credit.
- Then 067c (the "Where this goes" sorter).

## Open questions

- Should the chain deadline issue get its own fix?
- Carried over from 067a: a 'limit' refused reason; the `zz067-limit-check` test rows; key rotation.
