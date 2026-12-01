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
