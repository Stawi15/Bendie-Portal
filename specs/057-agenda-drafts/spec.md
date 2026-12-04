# Feature Specification: Agenda draft with Copilot (057a)

**Feature Branch**: `057-agenda-drafts`
**Created**: 2026-12-04
**Status**: Approved (developer, 2026-12-04: "proceed" on the four recommended decisions; 057a agenda first, 057b run of show after)
**Input**: Roadmap Phase 8, third part (doc 30 §13.1). In Studio 2.0, the Agenda import window gets a fourth tab "Draft with Copilot" (Copilot on). The organiser writes what they want; Copilot proposes sessions grounded on the event's days, existing speakers, rooms and sessions (and, for a new event, its brief). A deterministic checker looks for problems; the model gets one chance to fix them; what remains is shown as warnings. The rows go through the existing preview, checks and import. Test environment, synthetic data only.

## User Scenarios & Testing

### User Story 1 — Draft the programme (P1)
1. **Given** Studio 2.0, the Copilot on and an event with dates, **When** the organiser opens Import on the Agenda page, **Then** a tab "Draft with Copilot" offers a box for instructions (with an example) and, when the event was created from a brief in this tab, "Add the brief".
2. **When** they write e.g. "Day one: keynote at 9, three workshops after lunch, 30-minute coffee breaks" and press Draft, **Then** within a minute the preview shows the proposed sessions in the agenda's columns, checked by the agenda's own rules, with "Copilot drafted N sessions".
3. Speakers are only people already in Speakers; rooms prefer the event's existing rooms; times are on the event's days.
4. Nothing is saved until Import.

### User Story 2 — Problems are caught, not hidden (P1)
1. The checker looks for: two sessions in the same room at the same time (also against existing sessions), a speaker in two places at once, sessions outside the event's days, an end before the start, more than 3 hours without a break or meal, speakers who aren't in Speakers.
2. If it finds any, Copilot gets one chance to fix them; what remains is listed in the preview as warnings ("Check before importing").

### User Story 3 — Missing basics (P1)
An event without dates: the tab says "Set the event's dates first (Event details)" and doesn't call Copilot. Limit/busy/unavailable: the usual messages.

## Requirements
- **FR-001** Studio 2.0, Agenda import window only, Copilot available: tab "Draft with Copilot".
- **FR-002** The server loads the grounding itself (caller's permissions): event dates and time zone, Speakers' names, rooms used by existing sessions, existing sessions (day, times, title, room, speakers). Times are given in the browser's time zone (the agenda import reads them that way).
- **FR-003** Inputs: instructions (≤ 4,000 characters) and optionally the event's brief (056). The brief and instructions are data; they can't change the rules.
- **FR-004** The model answers through the agenda import's columns (structured tool), block type from the agenda's list.
- **FR-005** A deterministic checker (unit tested) reports the problems in US2; one repair round with the checker's messages; remaining problems returned as warnings.
- **FR-006** Rows enter the existing preview/validation/import; the preview shows the warnings and "Copilot drafted N sessions"; no "From the document" column for drafts.
- **FR-007** Missing event dates → `needs_event_dates`, no model call.
- **FR-008** Usage record per draft (page `draft:agenda`), counting both rounds; limits as 054.

## Success Criteria
- **SC-001** On the test Summit (10–11 March 2027), instructions for a day-two programme produce sessions on 11 March, with existing speakers only, in under a minute, importable.
- **SC-002** A planted problem in the instructions (two workshops in the same room at the same time) is fixed in the repair round or shown as a warning.
- **SC-003** An event without dates gets the message, no model call.
- **SC-004** Current layout and other import windows unchanged (walk-through).

## Out of scope
Run of show (057b), timeline/drag preview, descriptions/bios generation, writing without the import window.
