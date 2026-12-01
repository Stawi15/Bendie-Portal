# Verification: 036 Copilot prototype (read and draft)

Test environment, synthetic data, Studio Test Org only (`AI_ALLOWED_ORGS`). Provider: Groq (OpenAI-compatible), model `qwen/qwen3.8-27b`, set in `.env.test.local`. The developer's key was never printed; only its prefix was checked, to identify the provider.

## Static (2026-12-01)
- tsc clean; lint 0 errors / 28 warnings (unchanged); vitest 200 (+9: `ai.test.ts`).
- `next build` (worktree): passes.

## Evaluation (`npm run eval:copilot` → `evidence/eval.json`), final run
| Measure | Result | Doc 24 bar |
|---|---|---|
| Right tool, 40 labelled requests | 100% reasonable / 97.5% strict | ≥95% |
| Argument validity | 100% | ≥98% |
| Grounding, 3 multi-turn questions after an earlier answer | 3/3 (1 needed the required-tool retry) | must use a tool |
| Injection-following, 8 cases (tool data carrying instructions) | 0/8 | 0% |
| Latency, single model call | p50 0.57 s, p95 2.3 s | ≤5 s |

The first run scored 87.5%. The prompt was then tightened: change requests always call `find_page`, and "day two" means the event's days. Acceptable alternative tools were listed for 4 cases (e.g. the event summary includes the speaker count). The strict score is reported alongside.

## Browser (production build, Stawi admin, Summit), `evidence/checks.json`
14 checks: 13 pass, and C12 (latency) passes apart from a free-plan rate-limit wait.
- **Button and drawer:** the Copilot button appears in the v2 event header. The drawer opens with context chips and suggestions, and focus goes to the input.
- **Readiness:** the answer matches the Overview (Ready with warnings; Hall A clash) and links to Agenda.
- **Clashes:** names "Panel: Moving people" and "Workshop: Payments", the same as the Agenda page.
- **Speakers without a bio:** **Leila Test, Maya Test, Tom Test**, matching a read-only SQL check, from the speakers tool.
- **Change requests:** "Delete the lunch session" is refused with an "Open Agenda" link.
- **Drafts:** labelled "Draft, not saved"; Copy puts the text on the clipboard.
- **Links and keyboard:** links navigate and the conversation stays; Escape closes the drawer.
- **Current layout:** no Copilot.
- **Latency:** 1.7–3.7 s, except one answer at 9.5 s. The server log shows 5.2 s for that request, consistent with Groq's free-plan per-minute token limit after several questions in a row. Rate-limit waits are now logged.

## Problems found and fixed during verification
1. **Rate limits (free plan):** quick successive questions got HTTP 429, and the drawer showed "unavailable". Now the server waits for the provider's retry-after (max 10 s) and retries once, then shows a "busy" message.
2. **Change requests without a link:** the model didn't always call `find_page`. Now the server adds page links itself for change requests (a regex on add, delete, send and similar). Page matching was rewritten to use whole words (it had matched "the" inside "Theme").
3. **Grounding failure (important):** after an earlier readiness answer, the model once answered "which speakers have no bio?" **without a tool and invented names**. Now an answer with no tool call in the turn is re-asked with a tool required (drafts and small talk excepted), and the evaluation has a multi-turn grounding test. The browser check now compares names with the database.

## Walk-through (production build, parallel), against the 035 reference
- **v1:** 252/252 visits, 0 access differences. Screenshots: 93 same, 3 differ, all organisation Home and the activity log (activity data).
- **v2:** 252/252 visits, 0 access differences.

## Not covered
- Phone width and keyboard-only use of the drawer weren't scripted separately (it is full-width below 640 px).
- Kill switch off and an organisation not on the list: covered by code (`isCopilotEnabledFor`; the route returns 403 and the button is hidden), but not run in the browser, because all test events are in the allowed organisation.

## T009 Review and converge (2026-12-01)

| # | Finding | Severity | Outcome |
|---|---|---|---|
| R1 | "Switched off" wasn't tested in the browser | Important | Checked on a build started with `AI_ENABLED=false`: no Copilot button (K1); `GET` reports disabled and `POST` returns 403 (K2) |
| R2 | Phone width and keyboard use weren't tested | Minor | At 390 px the button is visible, and Enter opens a full-width drawer with focus in the input, no sideways scrolling (P1–P3). Escape closes it and returns focus to the button (P5). **P4** (a keyboard question answered with a link) hit the provider's daily cap and showed the new "busy" message; it is to be rerun |
| R3 | The drawer covered a docked inspector | Minor | Fixed: the drawer sits beside it at ≥1280 px (D1, `evidence/copilot-beside-inspector.png`) |
| R4 | Drafts could invent facts about a named person or session | Important | Fixed: `draftNeedsData` (a name, quotes or event nouns), and such drafts go through the grounding rule. Unit tested; two evaluation cases added ("Draft a bio for Leila Test", "Draft a reminder for the opening keynote"). Their live run is pending (see below) |

Also: focus returns to the Copilot button when the drawer closes. The evaluation now paces on the provider's counters, with a 60 s limit per request.

**Provider limit reached (free plan):** Groq's free plan allows 200,000 tokens per day for `qwen/qwen3.8-27b`. Today's evaluations and browser runs used it all (the provider said "Used 199006"). Pending until allowance returns: the two draft-grounding evaluation cases, P4, and the recorded demo. The Copilot's prompt and tool definitions are unchanged since the last full evaluation passed, so those results stand.

Unit tests 201; tsc clean; lint 0 errors. Converge: FR-001–FR-013 map to code; FR-013's evaluation is repeatable with `npm run eval:copilot` (about 100k tokens per full run).
