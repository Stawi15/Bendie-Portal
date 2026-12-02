# Verification: 044a Participants table

Test environment only.

**Test data:** the two existing unlinked "ZZ041" passengers (left from 041) were linked to the Tester event through the app's own link route and unlinked afterwards (201 / 200). No new passenger records were created, and the event is back to no participants.

## Static (2026-12-02)
- tsc clean; lint clean on the changed files; vitest +2 (`participants.test.ts`); `next build` passes (worktree).
- The current layout's `PlannerPeopleList` and the page's loading and saving are untouched; the page only chooses which list to render.

## Browser (`evidence/checks.json`): 11/11
| Area | Checks |
|---|---|
| Table | Studio 2.0 table; exact email → "Bendie attendee" badge; travel badges (No flight / No hotel / Unassigned) with "Add flight / Add hotel" links |
| Filters | No flight, No transport; search |
| Editor | a row opens today's editor in the side panel, the row is highlighted; Cancel closes and clears the highlight; Remove is shown to managers |
| Others | phone list with a travel summary and no sideways scrolling; no page errors; the current layout keeps today's list |

**Not shown in the browser:** booked travel. The test event has no flights or hotels; the positive labels are covered by unit tests on today's logistics summary.

## Walk-through (~5.5 min), against 043
v1 and v2 252/252. All four differences are pages captured mid-load (Activities, Planner logistics, Expo).
