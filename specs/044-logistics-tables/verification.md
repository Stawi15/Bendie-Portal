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

## 044a review fixes (2026-12-02, approved "fix 1–2, merge 044a and continue")
| # | Finding | Fix |
|---|---|---|
| 1 | Refreshing closed the editor | The open participant is in the address (`?participant=<id>`): a refresh or a shared link reopens it, closing removes it, and an unknown id says "That participant couldn’t be found." and is cleared |
| 2 | "Need someone to work inside Planner?" went to Planner Overview | In Studio 2.0 it opens Team & access; the current layout is unchanged |

**Problems found while checking fix 1, all fixed:**
1. After a refresh, the address step ran before the page had reopened the editor and dropped the id. It now waits for the restored row to be open.
2. The cached search parameters were stale, so closing didn't clear the id. It now reads the live address.
3. `router.replace` made Next fetch the page from the server for each change, which landed seconds late on this page. The table now uses the browser's history API (Next 15 keeps its router in step), which is instant.

Re-checked (`evidence/checks-fixes.json`): **17/17**. That covers the 11 table checks plus: Cancel clears the address; the open participant is in the address; a refresh reopens it; closing clears it; an unknown id is reported and cleared; the link goes to Team & access in Studio 2.0 and to Planner Overview in the current layout. Test passengers were linked and unlinked again (201/200).

**Note for other Studio 2.0 pages:** `useRecordParam` (Speakers, Content, Media, Agenda) also uses `router.replace`, so on slow pages its address update can lag by a few seconds. Logged for review; not changed here.

# Verification: 044b Vendors and Checklist tables

Test environment only. One vendor item ("ZZ044 projector") and one checklist item ("ZZ044 banner") were added through the side-panel editors, ticked, filtered, given a note, then deleted through the app. 0 ZZ044 rows remain on either page.

## Static (2026-12-02)
- tsc clean; lint clean on the changed files; vitest 243 (+3 `stages.test.ts`); `next build` passes (worktree).
- The current layout's lists and the pages' loading and saving are untouched; each page only chooses which list to render.
- Participants now uses the shared `useRecordAddress` hook. Its 17 checks were re-run: 17/17.

## Browser (`evidence/checks-044b.json`): 21/21
Each page (Vendors, then Checklist):
1. added through the panel and shown in the table;
2. ticking Packed / Sourced saves and shows "when · who";
3. the still-to-do filter hides the item, and the other filter shows it;
4. notes save inline and survive a reload;
5. clicking the item name opens the editor, highlighted, with `?item=` in the address;
6. a refresh reopens it;
7. closing clears the address;
8. delete with confirmation removes it.

Plus: no page errors; phone width with no sideways scrolling; the current layout keeps today's list.

Clicks on a tick, the notes box or Delete deliberately don't open the row, so working inside a row never pops the editor; the item opens from its name.

## Walk-through (~6.5 min), against 044a
v1 and v2 252/252. All five differences are mid-load captures (Planner logistics at 390/768 px, Expo).

## 044b review fix 2 (2026-12-02, approved "fix 2, merge 044b and continue")
`useRecordParam`, which keeps the open record in the address on every Studio 2.0 list page, now uses the browser's history API (`pushState` / `replaceState` / `back`) instead of Next's router, which re-fetched the page from the server on each change. Next 15 keeps `useSearchParams` in step. Behaviour is otherwise the same: Back closes, deep links put the list underneath, and the unsaved-changes guard applies.

Checks (`evidence/checks-record-address.json`): **35/35** on the Summit event's pages that have records: Speakers, Agenda, FAQs, Info center, Emergency and Everyone. Each page:
- opening updates the address in **0.0–0.2 s** (it used to take seconds on slow pages);
- Back closes it and clears the address; Forward reopens it; a refresh reopens it;
- Back with unsaved typing asks, and Keep editing keeps the record and address;
- Discard then closes (nothing saved).

The test event has no News, Expo, Event photos or Gallery records, so those pages weren't exercised; they use the same hook.

# Verification: 044c Tasks table

Test environment only. Two tasks ("ZZ044 task one / two") were added through the side-panel editor, had their statuses changed and saved, were filtered, searched and opened, then deleted through the app. 0 ZZ044 tasks remain.

## Static (2026-12-02)
- tsc clean; lint clean on the changed files; vitest 246 (+3 `tasks.test.ts`); `next build` passes (worktree).
- The current layout's `PlannerTaskList` and the page's handlers (`handleSaveStatuses`, `handleSelfAssigneeUpdate`) are untouched.

## Browser (`evidence/checks-044c.json`): 15/15
1. Two tasks added through the panel.
2. Status changes are held: "2 unsaved status changes", and both rows are marked Unsaved.
3. Leaving the page with them asks first (new in Studio 2.0; today only the browser-close warning).
4. "Save 2 changes" sends them together and the bar goes.
5. They survive a reload.
6. Choosing the saved status again clears the pending change.
7. Status filter; search.
8. The task name opens the editor, highlighted, with `?task=`; a refresh reopens it; closing clears the address.
9. Both deleted with confirmation.

Plus: no page errors; phone width with no sideways scrolling; the current layout keeps today's list.

**Not exercised in the browser:** the self-assignee path (a non-manager updating their own status and remarks). The test environment has no non-manager account with a Planner identity assigned to a task. That path calls the page's unchanged `handleSelfAssigneeUpdate`, and the draft logic matches today's list.

## Walk-through (~6.5 min), against 044b
v1 252/252, 0 differences. v2 252/252, 1 difference: the previous run's mid-load capture, now loaded.

# Verification: 044d Flights and Hotels tables

Test environment only. The two existing "ZZ041" test passengers were linked for the run and unlinked afterwards. One flight and one hotel booking were added through the side-panel editors and deleted through the app.

**Leftover test data, cleaned up:** an earlier failed run left test bookings behind, because its cleanup step never ran. They were deleted through the app, and the app's own data routes confirm **0 flights and 0 bookings** on the Tester event. The script now always cleans up, even after a failure.

## Static (2026-12-02)
- tsc clean; lint clean on the changed files; vitest 249 (+3 `logistics.test.ts`); `next build` passes (worktree).
- The current layout's Flight and Hotel lists, the Ground transport view and the page's handlers are untouched.

## Browser (`evidence/checks-044d.json`): 18/19
| Area | Checks |
|---|---|
| Flights (8) | added through the panel (Arrival badge); the Confirmed tick saves; Not confirmed hides it and Arrivals shows it; search by code; it opens with `?flight=` (and `view=flights` kept); a refresh reopens it; closing clears the address; deleted |
| Hotels (4 of 5) | added → "Pending" (needs a hotel); Not required hides it and Needs a hotel shows it; it opens with `?booking=`; a refresh reopens it |
| Others | nothing left (checked through the API, both lists); Ground transport keeps today's view; no page errors; phone width with no sideways scrolling; the current layout keeps today's list |

**The one failure** is the script's in-flow delete step for the hotel. Its Delete-button lookup raced a list reload. The booking was then deleted by the final cleanup, and "nothing left (API)" passed. The flight's delete step (F8) passed.

The flight editor requires a date ("Flight date is required"); the first run didn't fill one.

## Walk-through (~5.5 min), against 044c
v1 and v2 252/252. One difference each, both mid-load captures on pages this change doesn't touch (News, Theme).

## 044d review fix 1 (2026-12-02, approved "fix 1, merge 044d and continue")
The Logistics page's tab switch and its `?participant=` clean-up now use the browser's history API, read from the live address, instead of Next's router. Next's router re-fetched the page and landed late, and could overwrite a record opened just after switching tabs. Same visible behaviour in both layouts.

Checks (`evidence/checks-044d-fix.json`): **12/12**, 6 per layout:
- a tab switch updates `?view=` within 0.5 s, and again for Ground transport;
- tab switches still replace the entry (Back leaves the page, as before);
- the Participants deep link (`?participant=`) opens Add flight with the person preselected (side panel in Studio 2.0, dialog in the current layout) and then clears the parameter;
- no page errors.

One test passenger was linked for the run and unlinked afterwards.
