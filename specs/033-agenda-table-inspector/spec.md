# Feature Specification: Agenda Table and Inspector

**Feature Branch**: `033-agenda-table-inspector`

**Created**: 2026-11-26

**Status**: Draft

**Input**: User description: "Agenda table and inspector (roadmap docs/bendie-revamp/36 Phase 3, second half; docs 19 J3, 20, 21, 22, 30; constitution v2.0.0; follows the 031 list-editing contract). Architect blueprint confirmed by the developer 2026-11-26. In the Studio 2.0 layout (v2) the Agenda page becomes a sortable, filterable session table (day chips plus "All days"; default sort by start time; sort by title, location, type; filters by type, regular/breakout, has a conflict) with a side inspector for viewing, adding and editing a session (replacing the edit modal), unsaved-changes guard, and the open session in the page address. The current layout (v1) keeps today's page. Every current capability is preserved. New: deterministic conflict warnings (same location overlap, same speaker overlap, outside event dates; never blocking). All agenda reads/writes for v1 and v2 go through one shared agenda module; no database changes. Times stay in browser local time. Out of scope: Timeline view, drag and drop, Planner sync status, AI drafting, readiness engine, time-zone change."

## Context

Agenda is the second page moved to the Studio 2.0 way of working with lists (docs 20, 21), after the Speakers pilot (Feature 031). It reuses the table, the side **inspector** and the unsaved-changes guard from that pilot. Today the page is a list for one day at a time with a pop-up form; the pop-up hides the agenda, has no unsaved-changes protection and can't be linked to. Organisers also have no warning when two sessions clash in the same room or a speaker is double-booked (doc 19 J3).

The new page appears only in the Studio 2.0 layout (Feature 030). The current layout keeps today's Agenda page; switching layouts is the fallback.

A **session** is one item of the programme attendees see in the app's Agenda. It is either a **regular session** (everyone together) or a **breakout session** that splits into parallel rooms, each attendee going to one room.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Scan and narrow the agenda (Priority: P1)

An organiser opens Agenda in the new layout and sees the sessions of the first day in a table: time, title with type and breakout badges, location, speakers, and any conflict. They switch days or choose "All days", search, sort and filter (for example "all breakout sessions with a conflict").

**Why this priority**: Reviewing the programme is the most frequent Agenda task.

**Independent Test**: In the new layout, open Agenda on an event with sessions over several days; switch days, choose All days, search, sort by each sortable column, apply each filter.

**Acceptance Scenarios**:

1. **Given** an event with sessions, **When** the page opens, **Then** the first day's sessions are shown ordered by start time, with a day chip per day (each with its session count) plus "All days", and a summary of sessions and days.
2. **Given** "All days" is chosen, **Then** every session is listed in start-time order and each row shows its day.
3. **Given** the list, **When** the organiser types in search, **Then** only sessions whose title, description, location or any speaker's name contain the text are shown, and the day counts follow the search.
4. **Given** the list, **When** the organiser sorts by time, title, location or type, **Then** rows reorder by that column, ascending then descending, and the active sort is announced.
5. **Given** the list, **When** the organiser filters by session type, by format (regular or breakout) or to "has a conflict", **Then** only matching sessions are shown, filters combine with search and day, and one action resets them.
6. **Given** filters or search match nothing, **Then** a "No sessions match" message with a reset action is shown; **given** the event has no sessions, **Then** today's empty state (add a session or import a spreadsheet, or the read-only wording) is shown.

---

### User Story 2 - View, add and edit a session beside the agenda (Priority: P1)

The organiser opens a session and the inspector shows it beside the table. They edit any field, its speakers (with roles and order), its format and rooms, and save; add a new session (with "Save & add another"); or delete one. The fields, rules and messages are the same as today.

**Why this priority**: Editing replaces the pop-up form and is the core of the page.

**Independent Test**: Open a session, change fields and speakers, save; add a session and use Save & add another; try saving without a title, without times and with the end before the start; delete a session.

**Acceptance Scenarios**:

1. **Given** the table, **When** the organiser opens a row (click, or Enter on the focused row), **Then** the inspector shows that session and the table stays visible on wide screens.
2. **Given** the inspector, **Then** it offers today's fields: title, start, end, session type, location, description, format (regular or breakout), speakers, and under "More options" audience and accent colour (opened automatically when the session uses them).
3. **Given** changes are saved, **Then** the session, its speakers (in the chosen order and roles, the first being the lead speaker) and its rooms are saved as today, a confirmation is shown, and the table reflects the change without a page reload.
4. **Given** the title is empty, a time is missing or the end is not after the start, **When** saving, **Then** the same message as today is shown next to the field and nothing is saved.
5. **Given** "Add session", **When** the organiser saves with "Save & add another", **Then** the session is added and a new blank session opens that starts when the last one ended, with the same length, type and location.
6. **Given** part of a save fails (for example the rooms), **Then** what was saved is kept, the error says which part failed, and the inspector keeps the organiser's edits so they can retry.
7. **Given** the organiser deletes a session and confirms, **Then** it is removed and the inspector closes; cancelling keeps everything as it was.
8. **Given** a person who can't edit sessions, **Then** the inspector shows the session read-only, with no save, add or delete actions.

---

### User Story 3 - Breakout sessions keep working (Priority: P1)

The organiser makes a session a breakout, adds rooms (name, capacity, facilitator, room items) and chooses how attendees are placed. The inspector shows a summary of the rooms; "Edit rooms" opens today's room editor; the rooms are saved together with the session. Organisers and hosts can still manage who is in each room.

**Why this priority**: Breakouts are heavily used and fragile (doc 36 risk); they must not lose any behaviour.

**Independent Test**: Convert a regular session to a breakout, add two rooms, save; edit the rooms; switch it back to regular (confirm removal); open "Manage people" as an organiser.

**Acceptance Scenarios**:

1. **Given** a breakout session, **Then** the inspector shows its placement mode and each room with its capacity and headcount.
2. **Given** "Edit rooms", **Then** today's room editor opens with the session's rooms; changes there are kept with the session's other edits and saved only when the session is saved.
3. **Given** a breakout is switched to regular with rooms, **Then** the organiser is asked first, with the number of people who would be unassigned, exactly as today.
4. **Given** a breakout session is saved with no rooms, or with invalid rooms, **Then** the same messages as today are shown and nothing is saved.
5. **Given** a person who can manage breakouts (platform admin, organisation admin, event host or organiser) and a breakout with rooms, **Then** "Manage people" is available from the row and the inspector and opens today's people dialog.

---

### User Story 4 - See conflicts as you build (Priority: P1)

As the organiser builds the agenda, sessions that clash are flagged: two sessions in the same location at overlapping times, the same speaker on two overlapping sessions, or a session outside the event's dates. The warning shows on the row and, with details, in the inspector. It never stops a save.

**Why this priority**: Clashes are today found only by attendees or on the day; flagging them is the main new value (doc 19 J3).

**Independent Test**: Create two sessions in the same location that overlap, put one speaker on two overlapping sessions, and place a session after the event's end; check rows, inspector and the "has a conflict" filter; then fix each one.

**Acceptance Scenarios**:

1. **Given** two sessions in the same location (ignoring letter case and surrounding spaces) whose times overlap, **Then** both rows show a conflict warning and each inspector names the other session.
2. **Given** a speaker linked to two sessions whose times overlap, **Then** both are flagged and the inspector names the speaker and the other session.
3. **Given** the event has dates and a session starts before the event's first day or ends after its last day, **Then** that session is flagged as outside the event's dates.
4. **Given** sessions that only touch (one ends exactly when the next starts), sessions with no location, or a breakout session's own rooms, **Then** no location conflict is reported.
5. **Given** the organiser edits a session in the inspector, **Then** the conflicts for the edited times, location and speakers are shown before saving, and saving is never blocked by a conflict.
6. **Given** a conflict is fixed and saved, **Then** the warning disappears from both sessions.
7. **Given** a warning, **Then** it uses an icon and text, never colour alone.

---

### User Story 5 - Never lose unsaved changes, and link to a session (Priority: P1)

While editing a session, the organiser clicks another row, closes the inspector, follows a link, presses Back or reloads, and is asked before unsaved changes are thrown away. The open session is part of the page address.

**Why this priority**: Required for the inspector to replace the pop-up safely (doc 13 #4), matching the Speakers pilot.

**Independent Test**: Make an unsaved change (including only in the rooms or speakers), try each way of leaving; copy the address with a session open and open it in a new tab; press Back.

**Acceptance Scenarios**:

1. **Given** unsaved changes (fields, speakers or rooms), **When** the organiser closes the inspector, opens another row, adds a session, follows an in-app link, presses Back or Escape, **Then** they are asked whether to discard; keeping editing leaves everything as it was.
2. **Given** unsaved changes, **When** the organiser reloads or closes the tab, **Then** the browser's leave-page warning appears.
3. **Given** no unsaved changes, **Then** none of these actions ask anything.
4. **Given** a session is open, **Then** the page address identifies it; opening that address opens the same session on its day; Back closes the inspector.
5. **Given** an address for a session that doesn't exist, **Then** the list is shown with a short "That session couldn't be found" message.

---

### User Story 6 - Import and the current layout keep working (Priority: P1)

Spreadsheet import (CSV and Excel), including breakout rows and updating existing sessions, works in the new layout exactly as today. The current layout's Agenda page looks and behaves exactly as before.

**Why this priority**: No capability may be lost (constitution I, doc 16 row 22).

**Independent Test**: Import the template in the new layout (new sessions, an update to an existing one, a breakout with two rooms); use Agenda in the current layout as before.

**Acceptance Scenarios**:

1. **Given** the new layout, **When** the organiser imports an agenda spreadsheet, **Then** the same dialog, template, columns, row checks and results (new, updated, rooms) are used, and the table refreshes.
2. **Given** the current layout, **Then** the Agenda page looks and behaves exactly as before this feature.
3. **Given** either layout, **Then** the Planner agenda push and the attendee app read the same session data as before (nothing about how sessions are stored changes).

---

### User Story 7 - Works on any screen and by keyboard (Priority: P2)

On a laptop the inspector docks beside the table; on smaller screens it is a sheet; on a phone the table becomes a list. Everything works by keyboard and screen reader.

**Why this priority**: Organisers work on tablets and phones on site (doc 22); accessibility is required (constitution V).

**Independent Test**: Repeat stories 1–5 at 1440, 1024, 768 and 390 px and with the keyboard only.

**Acceptance Scenarios**:

1. **Given** a screen at least 1280 px wide, **Then** the inspector sits beside the table; narrower, it opens as a sheet that closes with Escape or a close button and returns focus to the row that opened it.
2. **Given** a phone-width screen, **Then** sessions show as a list (time, title, location, conflict) with no sideways scrolling; day chips, search, filters, add and import remain available.
3. **Given** keyboard-only use, **Then** every control and row can be reached and used with a visible focus indicator (at least 3:1), and the room editor and sheet keep focus inside while open.

### Edge Cases

- A session whose times are invalid in stored data (end before start): shown, flagged by the existing validation when edited; conflict checks skip it rather than fail.
- A session written elsewhere with linked speakers but no lead speaker: the first linked speaker is shown as lead (as today).
- An event without dates: the "outside the event's dates" check is skipped.
- A day chosen in the address or chips that has no sessions after a search: falls back to the first matching day (as today).
- The open session is on another day than the selected chip: the inspector still opens and the table switches to that session's day.
- Many sessions (over 200) and many speakers: the table and conflict checks stay responsive.
- Two people edit the same session: the last save wins (as today).
- The agenda fails to load: an error with a retry instead of an empty state; rooms or headcounts failing to load show today's messages.
- The permission check fails: the page is read-only and says so (as today).
- Switching layouts with a session open: the current layout ignores the session parameter.

## Requirements *(mandatory)*

### Functional Requirements

**Layout and fallback**

- **FR-001**: In the Studio 2.0 layout the Agenda page MUST show the new table and inspector; in the current layout it MUST look and behave exactly as before this feature.
- **FR-002**: The route, who can open the page, who can edit sessions (platform and organisation admins) and who can manage breakout people (also event hosts and organisers) MUST be unchanged; a failed permission check MUST leave the page read-only.

**Table**

- **FR-003**: The table MUST show day chips with session counts plus "All days", defaulting to the first day, and list sessions in start-time order with time (and day when All days), title with type and breakout badges, location (or room count), speakers (lead first) and conflict status, plus a session and day summary.
- **FR-004**: Search MUST match title, description, location and speaker names, case-insensitively, and the day counts MUST follow the search.
- **FR-005**: Users MUST be able to sort by time, title, location and type, in both directions.
- **FR-006**: Users MUST be able to filter by session type, by format (regular, breakout) and to "has a conflict"; filters MUST combine with search and day and be resettable in one action.
- **FR-007**: Empty, no-match, loading and load-error states MUST be shown as described.

**Inspector**

- **FR-008**: Opening a row MUST show the session in an inspector beside the table (wide screens) or as a sheet (narrower), without hiding the table on wide screens.
- **FR-009**: The inspector MUST offer today's fields, validation and messages, the speakers list (add, remove, reorder, role per speaker), the format choice, "More options" (audience, accent colour), save, add, "Save & add another" (next session starts when the last ended, same length, type and location), cancel and delete with confirmation.
- **FR-010**: For breakout sessions the inspector MUST show the placement mode and rooms with capacity and headcount, and "Edit rooms" MUST open today's room editor; room edits MUST be saved with the session, with today's rules (at least one room, room checks, confirmation before removing rooms with people).
- **FR-011**: "Manage people" MUST be available to people who can manage breakouts, for breakout sessions with saved rooms, from the row and the inspector.
- **FR-012**: People who can't edit sessions MUST see the inspector read-only.
- **FR-013**: A partly failed save MUST keep what was saved, say which part failed, and keep the organiser's edits for a retry (as today).

**Conflicts**

- **FR-014**: Conflicts MUST be computed from the agenda alone, the same way every time: (a) same location (case- and space-insensitive, non-empty) with overlapping times; (b) a speaker linked to two sessions with overlapping times; (c) a session starting before the event's first day or ending after its last day, when the event has dates. Touching times are not overlaps; a breakout's own rooms are not compared with each other.
- **FR-015**: Conflicts MUST be shown on the row and, with the other session and the reason, in the inspector; while editing, the inspector MUST show conflicts for the unsaved values; conflicts MUST never block saving.

**Unsaved changes and the address**

- **FR-016**: With unsaved changes (fields, speakers or rooms), every in-app way of leaving the session (close, another row, add, in-app link, Back, Escape, and the shell's guarded actions) MUST ask before discarding; reload and tab close MUST trigger the browser warning; without changes nothing asks.
- **FR-017**: The open session (or a new one) MUST be reflected in the page address; opening such an address MUST open the same inspector on that session's day; Back MUST close the inspector; an unknown session MUST show a short not-found message.

**Existing capabilities and shared rules**

- **FR-018**: Spreadsheet import (CSV and Excel) MUST use the existing dialog with the same template, columns, samples, row checks, breakout handling and update-matching, and refresh the table.
- **FR-019**: Every agenda read and write made by the Agenda page in both layouts MUST go through one shared set of agenda operations, so session, speaker-link, validation and import rules exist once (constitution II); the conflict rules MUST be part of it so later features (Timeline, readiness, drafting) reuse them.
- **FR-020**: How sessions, speaker links and rooms are stored MUST be unchanged, so the attendee app and the Planner push are unaffected.

**Accessibility, responsiveness and design**

- **FR-021**: Below 1280 px the inspector MUST be a focus-keeping sheet closed by Escape or a close button, returning focus to the opening row; motion MUST follow the reduced-motion preference.
- **FR-022**: At phone width the table MUST become a list with no sideways scrolling, keeping day chips, search, filters, add and import.
- **FR-023**: Every control MUST be keyboard-operable with a visible focus indicator of at least 3:1; sort, result counts and save results MUST be announced.
- **FR-024**: The new UI MUST use the Studio 2.0 tokens and status badges (icon plus text), no hard-coded colours except the session's own accent colour, and the copy standard (sentence case, British spelling).

### Key Entities *(include if feature involves data)*

- **Session** (agenda session): title, description, start, end, location, session type, audience, accent colour, lead speaker, display order, breakout placement mode. No schema change.
- **Session speaker link**: a speaker on a session with a role (speaker, panelist, moderator, facilitator, host) and an order.
- **Breakout room** and **room item**: rooms of a breakout session (name, capacity, facilitator, location, items), saved through the existing room rules.
- **Room assignment**: who is in which room; drives headcounts, managed in the existing people dialog.
- **Conflict** (derived, not stored): a session, the reason (location, speaker, outside dates), and the other session or speaker involved.
- **Event dates**: the event's start and end, used for the outside-dates check.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the current Agenda capabilities (doc 16 row 22 and stories 2, 3 and 6) work in the new layout, verified one by one.
- **SC-002**: In the current layout, the Agenda page shows no visual or behavioural change (walk-through access identical; screenshot differences data-only).
- **SC-003**: Every seeded clash (same location, same speaker, outside dates) is flagged on both rows and in the inspector, and 0 false conflicts are shown for touching sessions, empty locations or a breakout's own rooms.
- **SC-004**: Finding a given session by day, search or filter takes at most 2 actions from opening the page.
- **SC-005**: Editing a session takes the organiser from the list to a saved change without the list being hidden on screens 1280 px and wider.
- **SC-006**: 0 unsaved changes are lost silently across every way of leaving, including changes made only to speakers or rooms.
- **SC-007**: 100% of session links reopen the same session, and Back closes the inspector in 100% of tries.
- **SC-008**: At 390 px, 0 controls are hidden or clipped and there is no sideways scrolling.
- **SC-009**: Session validation, speaker-link saving, import and conflict rules each exist in exactly one place in the codebase.

## Assumptions

- Times are shown and entered in the browser's local time, as today; moving to the event's time zone is a separate decision and out of scope.
- Event dates come from the event's start and end; the last day counts as a whole day.
- Conflicts are warnings only; organisers may intentionally overlap sessions (for example parallel tracks in different rooms, which never conflict).
- Breakout rooms' own locations are not checked for conflicts in this feature; only the session's location is.
- Concurrent edits keep today's behaviour (last save wins).
- The current layout's Agenda page keeps its wording; the copy standard applies to the new UI only.
- Out of scope: Timeline view, drag and drop, the Planner sync status, AI drafting, the readiness engine, time-zone change, bulk actions, and database changes.
