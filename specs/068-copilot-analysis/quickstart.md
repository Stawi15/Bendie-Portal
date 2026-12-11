# Quickstart: validating 067b

Everything runs against the TEST projects with synthetic data. Build and run only in the scratch worktree (never the main folder: the dev server on :3000 uses `.next`).

## Prerequisites

- 067a merged (attachments, limits migration applied to TEST).
- Bendie Demo Org on TEST with its events linked to Planner; a platform-admin tester account; Copilot and Studio 2.0 on for the organisation.
- AI keys set for the scratch server (names only; values in the usual env file).

## 1. Unit tests

`npx vitest run src/lib/ai/analysis` covers: plan checks (every rule in data-model.md), each operation, compare matching (email, name, unclear), unreadable dates, figures sentence, plain-words description, catalog never contains sensitive fields.

## 2. Evaluation gate

`EVAL_ONLY=analysis npm run eval:copilot`: expect ≥ 27/30 questions exact with none wrong (SC-001), and every refusal case refused (SC-003). Save the JSON to `specs/068-copilot-analysis/evidence/`. Re-run `EVAL_ONLY=adversarial` (067a set) as well.

## 3. Browser checks (TEST, `next start -p 3450`)

| Check | Expected |
|---|---|
| Attach a 300-row guest CSV; "How many guests per company?" | Group table matches a manual count; the request to `/copilot` contains no row values |
| "Which guests have no email?" | 12 rows; CSV downloads exactly 12 rows with escaped formulas |
| "Any duplicate emails?" | The duplicated groups |
| Demo event: "Which participants have no hotel?" | Matches Logistics › Hotels; "Show these" opens Participants showing only them, with the Copilot chip; Clear restores the list |
| "Which tasks are overdue, by owner?" | Groups match the Tasks page |
| "Which sessions have no speaker?" | Matches the Agenda |
| Compare: "Who on this sheet isn't in Participants?" | New / matched by email / by name / unclear counts; nothing changes in Planner |
| "How many guests have a passport number?" | Explains sensitive columns aren't used; no table |
| Follow-up "now only Nairobi" | Refines the previous plan; new figures |
| Event without Planner: "How many flights land on the 14th?" | Says the event isn't linked to Planner |
| Sign in as a user without Planner access; ask about flights | "You can't see Flights for this event" |
| Throttle network; ask about a large list | Stops at 15 s with "narrow the question" |

Record results in `specs/068-copilot-analysis/evidence/browser-checks.json`, with screenshots of the answer view and the "Show these" chip.
