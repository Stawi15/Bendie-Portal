# Feature Specification: Run of show (Studio 2.0)

**Feature Branch**: `046-run-of-show` | **Created**: 2026-12-03 | **Status**: Built

**Input**: Roadmap Phase 5, Run of show (doc 17: "Planner agenda + Production → Run of show, one timeline, two layers"; doc 19 J6). Doc 17 assumed production rows hang off agenda sessions, but **no data link exists** between a Planner agenda item and a production session; only Production's parallel tracks link to a parent session. On 2026-12-03 the developer chose **"One timeline, two layers"**: no guessed nesting. No database or API changes. The current layout is unchanged.

## User story — the day at a glance (P1)
**Run of show** (Programme, Studio 2.0, Bendie Planner events) shows one timeline per day:
- agenda items and production sessions in start-time order, each labelled **Agenda** or **Production**;
- Production's parallel tracks nested under their parent session ("Parallel track");
- production sessions with notes or stage-hand notes marked **Internal notes** (team only, J6);
- agenda items pushed from the Bendie agenda labelled "From Bendie agenda" and not editable here, as today;
- a layer filter (Both / Agenda / Production) and search.

Adding, editing and deleting use today's editors in the side panel, with the same logic as the Agenda and Production pages. The open entry is in the address (`?entry=`). The Agenda and Production pages stay reachable from Run of show, for spreadsheet imports. In the Studio 2.0 sidebar they fold into Run of show.

**Acceptance:**
1. An agenda item and a production session on the same day appear in time order and are never nested under each other.
2. A parallel session sits under its parent.
3. Notes show "Internal notes".
4. Editing opens in the side panel and a refresh reopens it.
5. If one layer isn't readable, the other still shows, with a note.

## Requirements
- **FR-001:** No nesting across layers (nothing guessed); nesting only via `parentProductionId`.
- **FR-002:** One copy of the load / save / delete logic: lifted verbatim from the two pages into `usePlannerAgenda` and `usePlannerProduction`, used by those pages and by Run of show.
- **FR-003:** v2 only; both old addresses still open their pages (current layout unchanged).
