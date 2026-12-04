# Feature Specification: Run-of-show draft with Copilot (057b)

**Feature Branch**: `057b-run-of-show-drafts`
**Created**: 2026-12-04
**Status**: Approved with 057 (developer, 2026-12-04: "proceed"; 057a merged, then "proceed to the next stage")
**Input**: Doc 30 §13.2. On Planner events, the Production (run of show) import window gets "Draft with Copilot" (Studio 2.0, Copilot on). From the event's Planner programme and the organiser's instructions, Copilot proposes production rows: one per programme session with its technical needs (mic, presentation, main screen, stage-hand notes, guest experience), plus preparation/soundcheck and transition rows where asked. A deterministic checker runs; one repair round; the rows go through the existing production preview and import (Planner only; never the attendee app).

## User Stories
1. **Draft the run of show (P1):** on a Planner event with a programme, the production import offers "Draft with Copilot"; instructions like "a 20-minute soundcheck before each keynote, handheld mics for panels, slides on the main screen for talks" give rows in the production columns, checked by the production import's own rules, nothing saved until Import. The preview says the rows are internal (Bendie Planner only).
2. **Problems caught (P1):** the checker flags rows outside the programme's days, end not after start, preparation rows that overlap another session in the same room, rows that repeat existing production rows (dropped), and programme sessions left without a production row.
3. **Missing basics (P1):** no Planner programme yet → "Add the programme in Bendie Planner's Agenda first" (no model call); no permission to manage production → no tab (the import button already needs it).

## Requirements
- **FR-001** Studio 2.0, production import window, Copilot available, Planner event: tab "Draft with Copilot".
- **FR-002** Grounding loaded on the server with the caller's Planner access (same checks as the Planner pages): programme items (date, times, title, room, track, speakers, type), existing production rows, rooms. The caller must be able to manage production.
- **FR-003** Rows in the production import's columns; one production row per programme session (same title, date, times, room) unless the instructions say otherwise; prep/transition rows only when asked; never invent people (participants only from the programme's speakers).
- **FR-004** Deterministic checker + one repair round (as 057a); repeats of existing production rows dropped.
- **FR-005** Production rows are written only through the existing production import (Planner); no Bendie table is touched.
- **FR-006** Usage record per draft (page `draft:production`).

## Success Criteria
- **SC-001** On a test Planner event with a 5-item programme, instructions produce one production row per session with technical fields, on the programme's days, importable, in under a minute.
- **SC-002** A Planner event without a programme gets the message, no model call.
- **SC-003** Other import windows and the current layout unchanged (walk-through).

## Out of scope
Writing production rows outside the import window; parent/child (parallel) links; Bendie agenda as a source (the programme push already copies it into Planner).
