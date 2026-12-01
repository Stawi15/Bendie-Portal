# Verification: 034 Event Readiness Engine

Test environment only. Read-only throughout: no test data was changed.

## Static (2026-12-01)
- tsc clean; lint 0 errors / 28 warnings (unchanged); vitest 165 passed (147 + 18 in `readiness.test.ts`).
- `next build` (separate worktree at 1299149): passes.

## Reports against the database
The Stawi admin's reports were checked against SQL on the test project:
- **Summit:** Ready with warnings; the 1 warning is 2 sessions clashing in Hall A, the same as the Agenda page. Recommended: 1 talk without a speaker; 8 speakers with an incomplete profile (3 without a bio, 8 without a photo); Hero & Branding not filled in. App users: 31. All match SQL.
- **Tester:** Not ready. Its only members are portal admins, so "Nobody can use the app yet"; today's Dashboard also shows 0 attendees with access. Planner is set up, with no participants yet.
- **Org admin:** the same results.
- **Event staff:** Summit is the same. Tester isn't visible to them, so the report returns 404 and the event is left out of the summary: nothing revealed, nothing falsely "missing".
- The summary route's headlines match each Overview.

## Comparison with today's Dashboard (SC-002)
Section content uses the same shared check map (`readiness/sections.ts`), so recommended and optional sections agree by construction:
- Summit, which has no modules chosen: hero, agenda and emergency are recommended, the rest optional.
- Tester: those three plus its chosen modules.

Required items:
- Summit: both say done (26 people with the attendee role; 31 app users).
- Tester: both say not done.

Intended differences: any app role now counts (staff-only events pass), and a missing end date or time zone is blocking.

## Browser checks (`evidence/checks.json`), 18/18
- Overview headline, counts, What's next, area cards (People "All clear"), grouped issues with why, collapsed Done/Optional.
- Fix this opens the Agenda; a row's Fix opens Speakers.
- Tester: Not ready with the blocking group first.
- v2 org list: a Readiness column, with the Summit row matching its Overview.
- v1 list still shows "Setup basics N of 8"; the v1 Dashboard has no readiness report.
- 390 px with no sideways scroll; event staff see the same Summit headline; no page errors.

## Walk-through (2026-12-01), production builds, parallel (`tools/walkthrough_fast.py`)
- Reference: `redesign` 25eaa81 (v1), on port 3301. This branch: on port 3401. All three runs at once took 6 minutes; the old sequential dev-server method took over 2 hours.
- **v1:** 252/252 visits, 0 access differences. Screenshots: 95 same, 1 differs only by the order of two activity-feed entries logged at the same time (data).
- **v2:** 252/252 visits, 0 access differences.
- 0 timeouts in any run.

## T014 Review and converge (2026-12-01)

| # | Finding | Severity | Outcome |
|---|---|---|---|
| R1 | The v2 Overview lacked four Planner reminders that today's Dashboard shows: outstanding tasks, unsourced checklist items, vendor items not on site, and an empty production schedule | Important | Fixed: `planner.tasks`, `planner.checklist`, `planner.vendors` (logistics) and `planner.production` (programme), all recommended. Each applies only when its module is in use, as on the Dashboard; a module with nothing in it is not applicable |
| R2 | The networking content item said "No question rows yet" | Minor | Fixed on the Overview only ("No networking questions yet"); the Dashboard keeps its wording |
| R3 | Org Home makes two summary requests (the list and the Next milestone card) | Minor | Deferred to the Phase 5 org workspace rebuild |

Re-check: 20/20 readiness tests (167 in total); lint 0 errors / 28 warnings; tsc clean. The live Tester report shows Checklist and Vendors as not applicable (nothing in them yet); Tasks and Production don't appear because those modules aren't chosen. The Summit networking wording is updated. The rule-only changes don't touch v1, so the walk-through wasn't repeated.

Converge: FR-001–FR-015 all map to code; FR-007 deferred rules are listed in `rules.ts` (`DEFERRED_RULES`) and in the contract; no tasks appended.
