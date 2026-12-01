# Verification: 033 Agenda Table and Inspector

Test environment only (Bendie test project). Dev server started with `.env.test.local`; every browser script keeps the production-request guard.

## Static (2026-11-26)
- tsc clean; lint 0 errors / 28 warnings (unchanged baseline); vitest 147 passed (129 + 18 in `agenda.test.ts`).
- `next build` in a separate worktree at 980463e: passes.

## v2 browser checks (`evidence/checks.json`), 45/45
Stawi admin on Summit, 1440 px:
- day chips with counts and All days; first day in time order; All days with day labels; search (day counts follow); sort by title; type filter; has-a-conflict filter (the 2 seeded Hall A sessions); no-match state;
- inspector beside the table with `?session=`;
- unsaved-changes guard: switching rows, Escape, Back (address restored), sidebar link, Cancel; discard closes and clears the address; a speaker-only change counts;
- validation messages; Save and add another (next starts at the last end, same length and location);
- conflicts: live location conflict before saving (case/space-insensitive), saved anyway, both rows flagged; live speaker conflict; outside the event's dates; touching sessions not flagged;
- breakouts: switching to breakout seeds a room; Edit rooms dialog, where Escape closes only the dialog; Done updates the summary; saved row shows the breakout; Manage people opens, and Escape closes only it; switching back to regular asks first; rooms removed on save;
- deep link opens on the session's day; Back closes and stays on Agenda; unknown id shows the not-found message;
- no page errors.

Event staff: no Add or Import; inspector is read-only ("view only", disabled fields, no footer).

Org admin at 390 px: list mode with no sideways scroll; the inspector opens as a sheet.

The ZZ033 test sessions were deleted through the UI afterwards (checked by a read-only query: none left).

App fixes made during the run:
- the Manage people and Edit rooms dialogs didn't get focus, so Escape did nothing; `focusLatestModal()` fixes this;
- a race where a speaker added before the session's speakers loaded was overwritten; speakers now show a skeleton until loaded;
- the time fields were cut off in the 400 px panel; they are now full width.

Script-only issues:
- Playwright's cached `page.url` was stale after history changes, so the checks now read `location`;
- text in capitals in the badges;
- a radio that waits for a confirm.

## Speakers re-check (`useRecordParam` moved out of SpeakersPageV2), 9/9
open, switch, guarded Back restores the address, discard, deep link + Back, unknown id, add (address becomes the id), remove, no page errors.

## Walk-through (2026-12-01), against a same-day reference (`redesign` df40bce, v1, port 3300)
- **v1 (this branch):** 252/252 visits; 0 access differences; **0 screenshots differ**. The current layout is unchanged.
- **v2 (this branch):** 252/252 visits. The first pass had 13 differences: 12 timeouts from a slow dev server, plus 1 no-access flag on Tester › News for event staff. All 13 were revisited on both servers with longer waits and match. v2 access equals the reference.

## Not covered by the scripts (honest gaps)
- 1024 px (sheet below 1280) and keyboard-only passes weren't scripted separately. The sheet and focus behaviour come from the 031 `RightPanel.Portal`, `DataTable` and `DirtyGuard` that were verified in 031; the 390 px run exercises the sheet.
- Spreadsheet import in v2 wasn't run in the browser. The import code moved unchanged, is unit tested (parse/refine), and the v2 page uses the same dialog and functions as v1.

## T017 Review and converge (2026-12-01)

| # | Finding | Severity | Outcome |
|---|---|---|---|
| R1 | The inspector reloaded the session's speakers on every agenda refresh, which could wipe speakers added after a save | Important | Fixed: speakers load once per session opened, and the saved speakers (with their new ids) are reloaded right after each save |
| R1b | Found while fixing R1: after a save, new rooms kept their "new" marker, so a second save without reopening would send them as new rooms (recreating them and dropping their people) | Important | Fixed: the session's saved rooms are reloaded after each save (`listSessionRooms`) |
| R2 | Visible "Actions" header over a mostly empty column | Minor | Fixed: `DataTable` column `hideHeader` (screen-reader-only header) |
| R3 | Day chips use tab roles without arrow-key movement (as on today's page) | Minor | Deferred to the Timeline feature, which redesigns day navigation |

Browser re-check of the fixes (5/5): the Actions header is hidden; after a save the room shows as saved; a second save leaves no changes outstanding; a speaker added after a save survives the refresh; no page errors. Database check after three saves: 1 room, 2 speaker links, no duplicates. The test session was deleted in the UI.

Converge: every FR-001–FR-024 maps to code; no gaps, so no tasks appended. Re-run: tsc clean; 147 tests; lint 0 errors / 28 warnings.

## Correction (2026-12-01)
The 033 walk-through compare script looked for `.png` screenshots, but the walk-through saves `.jpg` files in role folders, so "0 screenshots differ" compared none. Re-run with the fixed script: v1 against the reference gives 94 same and 2 differing. Both differences are activity-feed timestamps ("Just now" against "18m ago"), which is data. The conclusion stands: v1 was unchanged.
