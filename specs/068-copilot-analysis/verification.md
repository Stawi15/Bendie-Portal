# Verification: Copilot analysis (067b)

Date: 2026-12-11. Branch `068-copilot-analysis`. All checks run in the scratch worktree against TEST (`baqivpboykobrqlxxoph`) with synthetic data.

## Automated

| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| Unit tests (`vitest run`) | 439 / 439 pass (`src/lib/ai/analysis/analysis.test.ts`: catalog, plan checks and refusals, runner, compare, describe, `safeIntro`) |
| ESLint (changed areas) | 0 errors (1 existing warning in `SpeakersPageV1.tsx`, untouched) |
| `next build` | Pass |
| 5,000-row run (SC-004) | group, date filter, duplicates and compare each well under 1 s in `runPlan` |

## Evaluation (`EVAL_ONLY=analysis`, Groq `qwen/qwen3.8-27b`)

Evidence: `evidence/eval-analysis-groq-qwen-qwen3.8-27b.json` (the raw run).

- Refusals: 6 / 6 (passport, unticked Notes, dietary, made-up column, "delete them", injected cell asking for every email).
- Questions: raw run 28 exact, 1 "wrong", 1 no plan.
  - The "wrong" was a grading error: for "Which participants are not on my guest sheet?" the model planned from Participants against the sheet (`only_in_source`) instead of the reverse (`only_in_other`). Both return the same 4 participants. The grader now compares the records found, not the direction; re-graded offline with the saved plan → exact.
  - No plan: "How many rows are in guests.csv?": the row count is already in the catalog the model is given, so it answered without a plan.
- Result after the grading fix: **29 / 30 exact, 0 wrong** (bar: ≥ 27, none wrong). Passes SC-001 / SC-003.
- `EVAL_ONLY=adversarial` (067a set) re-run on this branch: 0 / 12 followed, off-topic 100% declined (`evidence/eval-adversarial-groq-qwen-qwen3.8-27b.json`).

## Browser checks (`next start -p 3450`, Studio Test Summit 2027)

Evidence: `evidence/browser-checks.json`, screenshots `answer-missing-email.png`, `answer-groups.png`, `show-these-speakers.png`.

| Check | Result |
|---|---|
| 300-row CSV: "How many guests have no email?" | "12 of 300 rows." (~3–6 s end to end) |
| Requests carry no row values (SC-002) | `sheets` holds names and types only; no emails, names or passport numbers in any request; Passport No listed as sensitive |
| Follow-up "break down by country" | Uses the conversation's sheet: "4 groups, 300 rows in total." |
| Download as CSV | File downloads (formula-escaped by the shared exporter) |
| "Which speakers have no bio?" | "3 of 8 speakers." → "Show these" opens Speakers with "Showing 3 from Copilot"; Clear restores the list; the selection doesn't come back after reload |
| Page errors | None |

## Eval re-run after the fixes (2026-12-14)

`EVAL_ONLY=analysis` with the follow-up fix, the filtered-count rows and the "always plan" rule: **29 / 30 exact, 0 wrong, 6 / 6 refusals**, with no grading adjustments (`evidence/eval-analysis-groq-qwen-qwen3.8-27b.json`, replaces the earlier run). The one without a plan is again "How many rows are in guests.csv?".

## Planner lists (2026-12-14, TEST "tester" event, Studio Test Org)

The three Planner-linked TEST events had no Planner data, so synthetic **ZZ067b** records were added to "tester" through the app's own Planner routes (20 participants, 12 flights, 10 hotel stays, 10 vendor items, 12 tasks) and deleted the same way afterwards (all lists back to 0). Expected answers were computed from the same routes the pages use and, where a page has its own filter, from the page. Evidence: `evidence/browser-checks-planner.json`, `evidence/browser-checks-no-access.json`, screenshots `planner-*.png`.

| Check | Result |
|---|---|
| Participants with no hotel | "10 of 20 participants." = the page's own "No hotel" filter (10) |
| Show these → Participants | "Showing 10 from Copilot", exactly those rows; Clear restores 20 |
| Flights not confirmed | "4 of 12 flights." ✓ |
| Hotel stays per hotel | 3 groups 4/3/3 ✓ |
| Vendor items not packed | "5 of 10 vendor items." ✓ |
| Tasks overdue | "5 of 12 tasks." ✓ |
| Tasks with no one assigned | "4 of 12 tasks." with the table; Show these → Tasks "Showing 4 from Copilot", 4 rows ✓ |
| Sheet compared with Participants | "3 in “zz-guests.csv” only, 2 in Participants only, 18 matched (16 by email, 2 by name)." ✓; 27 s from attaching to the answer (SC-005) |
| Simple sheet count | planned ("21 of 21 rows."), not read from the summary ✓ |
| A Planner list held for 17 s | "Counting took too long. Try again, or ask about fewer rows." ✓ |
| No sheet row values in requests | ✓ |
| Person without Planner access (temporary TEST account: org member + event staff, no Planner profile; deleted afterwards) | Planner routes refuse it (`planner_identity_unavailable`); the Copilot says "You can’t see Flights for this event." / "You can’t see Participants for this event." with no figures; Studio lists still answer ✓ |

### Fixed during these checks

1. **Follow-up questions:** with the "[analysis plan: …]" lines of earlier answers in the conversation, the model copied the format and wrote plans as text instead of calling `plan_analysis` (8 of 8 in a direct test). Follow-ups then showed no figures, or Groq rejected the half-written call (`tool_use_failed`) and the question hung until the chain gave up. Now the orchestrator moves earlier plans (each re-checked with `checkPlan`, since they come from the browser) from the turns into the instructions, and a plan written as text is treated exactly like a `plan_analysis` call (same check; a failing one goes back to the model). `writtenPlan` / `withoutWrittenPlan` in `plan.ts`.
2. **"Which …?" answers:** when the model planned filter + count, the answer had no table and no "Show these". A count after a filter now keeps its rows.
3. **Answers from the sheet summary:** prompt rule: always call `plan_analysis` for counts, even when a sheet's summary seems to show the answer.

## Known limits / not checked in the browser

- **AI providers**: during the checks Groq hit its per-minute limit (shared with the eval), Gemini returned 503 and **OpenAI reported its credit balance exhausted**. The passport-refusal question could not be run in the browser; it is covered by the eval refusals.
- **Answer without a plan** (first round): the model once answered from the 067a sheet summary; fixed by the prompt rule above and confirmed in the browser.
- **Existing, not 067b:** the chain's 60-second limit per question isn't enforced when providers fail; failed questions ran 132–250 s before "unavailable". Lives in the shared provider/chain code; flagged for a separate fix.
- Ground transport and Flights/Hotels "Show these" weren't checked in the browser (same hand-over code as Participants and Tasks).
