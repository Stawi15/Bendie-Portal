# Verification: 046 Run of show

Test environment only. Each run added one agenda item ("ZZ046 Keynote") and two production sessions ("ZZ046 Sound check", and "ZZ046 Mic team" as its parallel track with a note) through the side panel, then deleted them through the app. The current-layout check added and deleted "ZZ046 v1 item". **Nothing remains** (checked through the app's agenda and production routes after every run).

## Static (2026-12-03)
- tsc clean; lint clean on the changed files; vitest 255 (+3 `runOfShow.test.ts`); `next build` passes (worktree).
- **Logic lifted verbatim:** every logic line of the two original pages is present in `usePlannerAgenda` / `usePlannerProduction` (only import lines differ).

## Bug found and fixed (live today, on main too)
The Production list is read from `production_sessions_v`, which has **no `parent_production_id`**. Every listed session therefore had no parent:
- Today's Production page opened a parallel session's editor with "No parallel parent".
- **Saving that edit sent `null`, so the session was silently detached from its parent** (`updates.parent_production_id = patch.parentProductionId ?? null`).

`listSessions` now also reads the links from the base table `production_tasks` (as `getSession` does) and fills them in. This fixes the current layout too. The check confirmed the view lacks the column (read-only schema query on the test Planner database).

## Browser (`evidence/checks.json`): 18/18 (second run)
1. The sidebar shows Run of show (current), with the Planner Agenda / Production entries folded in.
2. An agenda item added through the panel, labelled Agenda.
3. Time order within the day: Sound check (08:30) before Keynote (09:00).
4. **The parallel session is nested under its parent, and the agenda item is not** (no guessed links).
5. Notes show "Internal notes".
6. **Editing a parallel session shows its parent** (the fix).
7. Layer filters (Agenda, Production); search keeps the parent of a matching track.
8. An entry opens in the side panel with `?entry=`; a refresh reopens it; closing clears it.
9. The Production page still opens (shared logic), with the breadcrumb "Run of show".
10. Nothing left (API); no page errors.
11. **Current layout:** the Agenda page adds and deletes through its dialog (shared logic); the Production page loads.

**Also fixed during checks:** the open entry was restored as soon as either layer loaded, so an agenda entry could be reported "couldn’t be found" when Production arrived first. It now waits for both layers; the refresh check passed in both final runs. The first final run's only failure was R11 reading the navigation before the page loaded; it passed in the second run.

## Walk-through (~6.5 min), against 045
v1 252/252, 0 differences. v2 252/252, one page captured mid-load (Tester › Agenda).
