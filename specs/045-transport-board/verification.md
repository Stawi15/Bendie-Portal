# Verification: 045 Ground transport board

Test environment only. One test passenger ("ZZ041 VIP Guest") was linked for each run and unlinked afterwards.

**Test data that can't be removed through the app:**
- The first run created a movement, "ZZ045 airport pickup", with two vans ("ZZ045 Van #1/#2", capacity 1).
- Planner keeps passenger-assignment history, and the database blocks deleting any vehicle that has ever had a passenger. The app shows "Unassign all passengers from this vehicle first", even when the vehicle shows none. So a used movement can't be deleted.
- This movement now has **no passengers** (checked through the API). Later runs reuse it instead of creating more. Removing it needs a direct delete on the test Planner database, which is left to the developer.

## Static (2026-12-02)
- tsc clean; lint clean on the changed files; vitest 252 (+3 `transport.test.ts`); `next build` passes (worktree).
- The current layout's list and every existing handler are untouched; `handleMoveTo` is new and calls the existing move endpoint.

## Browser (`evidence/checks.json`): 13/13
1. The test movement is a card (reused).
2. Two vehicles as columns, with occupancy 0/1.
3. A passenger assigned through the panel's Assign form → "1/1 seats · full".
4. **The passenger's name is visible on the chip** (added after the first run showed it squeezed out).
5. **Dragging the chip to Van #2 moves the passenger**, and it persists after a reload.
6. The keyboard way: Move… (the form in the side panel) moves it back.
7. Search by passenger highlights the chip; a search with no match shows nothing.
8. Unassign with confirmation.
9. Only the reusable test movement remains, with no passengers (API).
10. No page errors; the current layout keeps today's nested list.

**Found and fixed:** in a narrow column the "Boarded" badge and the Move… / Unassign buttons squeezed the passenger's name to zero width. The first run's check passed because the name was still in the page text. Chips now have two lines (name and Boarded, then actions), and a check measures the name's width.

## Walk-through
The first attempt was invalid: the computer slept overnight mid-run ("took 43,260 s"), so pages timed out. A fresh run follows below.
Fresh run (2026-12-03, ~5 min), against 044d: v1 and v2 252/252. One difference each, both the previous run's mid-load captures now loaded (Tester › News, Tester › Theme); access, redirects and headings otherwise identical.
