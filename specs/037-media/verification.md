# Verification: 037 Media in Studio 2.0

Test environment only.

**Test data:**
- the Summit event had no gallery posts, so one synthetic post ("ZZ037 test post", by a synthetic attendee) was inserted on the test database and then deleted through the new Gallery page (G6);
- the ZZ037 event photos and the zz037 files were removed through the UI;
- a read-only SQL check confirms nothing is left.

## Static (2026-12-02)
- tsc clean; lint 0 errors / 28 warnings (unchanged); vitest 207 (+6 `media.test.ts`).
- `next build`: passes.
- The three v1 pages are moved with identical rendered markup (JSX diffed against the original routes).

## Browser, Studio 2.0 (`evidence/checks.json`): 22/22
| Area | Checks |
|---|---|
| Gallery | post in the grid; opens large with poster and actions; hide → leaves Visible, shows under Hidden with a badge; unhide; search; delete with confirmation |
| Event photos | image required; two added at the end; move up; feature from the card; delete |
| Files | two uploaded; same name asks before replacing, and cancel skips; replace uploads the new version; search; copy link (signed URL); delete |
| Phone | 390 px, no sideways scrolling on all three; no page errors |

**Bug found and fixed:** after cancelling a replacement, choosing the same file again did nothing, because the picker kept its value. The picker is now cleared as soon as files are read.

## Walk-through (production build, parallel), against the 036 reference
- **v1:** 252/252 visits, 0 access differences. Screenshots: 88 same, 8 differ. Seven are organisation Home and the activity log (activity data and greeting). One is Tester › Planner logistics at 1024 px, captured while still loading because the server was busy with two parallel runs; its access result is identical.
- **v2:** 252/252 visits, 0 access differences.

## T008 Review and converge (2026-12-02)
| # | Finding | Severity | Outcome |
|---|---|---|---|
| R1 | Clicking a Files row opened the file in a new tab | Minor | Fixed: `DataTable.onOpenRow` is optional. Files rows don't open; the explicit Open / Copy link / Delete buttons do, including on phone list items. Re-check 6/6: a 1440 px row click opens nothing; at 390 px the list item has the buttons and delete works; Speakers rows still open the inspector |
| R2 | Gallery loads every post at once (as today) | Minor | Deferred: add "Load more" when an event has hundreds of posts |
| R3 | No progress within a large upload | Minor | Deferred |

Converge: FR-001–FR-006 map to code; no tasks appended. Tests 207; tsc clean; lint 0 errors.
