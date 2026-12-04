# Feature Specification: Event builder (start a new event from a brief)

**Feature Branch**: `056-event-builder`
**Created**: 2026-12-04
**Status**: Approved (developer, 2026-12-04: "proceed" on the four recommended decisions)
**Input**: Roadmap Phase 8, second part (doc 29). In Studio 2.0's "New event" sheet, when the organisation's Copilot is on: "Start from a description or brief" (typed text, or a PDF/DOCX/TXT file). Copilot fills the sheet's own fields, each marked Found (with its quote), Needs you or Suggested (with a reason). The organiser checks and presses the usual Create event (a draft). Afterwards the event's Overview shows what else the brief contains (speakers, sessions, FAQs, sponsors, attendees) and the import windows can read the same brief (055). Test environment, synthetic data only.

## User Scenarios & Testing

### User Story 1 — Fill the New event sheet from a brief (P1)
1. **Given** Studio 2.0 and the Copilot on, **When** the organiser opens New event, **Then** a box "Start from a description or brief" is offered above the fields (with the notice that the text is sent to the AI provider); with the Copilot off, the sheet is unchanged.
2. **When** they type a description or drop a brief and press Read, **Then** within a minute the name, dates, location, time zone, products and modules are filled where the brief supports them.
3. Each filled field is marked: **Found** (a quote from the brief is shown), **Suggested** (time zone, products, modules, a name that isn't word for word: with the reason) or **Needs you** (left empty).
4. Dates and the location are only filled when found in the brief. The time zone is never filled silently: it's suggested from the location and marked to check.
5. Products are only suggested among those the organisation has; modules only from the existing optional modules of the chosen products.
6. Nothing is created until the organiser presses Create event; the event is a draft, as today.

### User Story 2 — Use the rest of the brief (P2)
1. After creating, the event's Overview shows "From your brief", with how many speakers, sessions, FAQs, sponsors and attendees the brief mentions, and a link to each page, speakers first.
2. On those pages, the import window's "Read a document" offers "Use the brief from creating this event", which reads it into that screen's columns (055).
3. The brief's text is kept only in this browser tab for that event; the card can be dismissed (which forgets it).

### User Story 3 — Failures and limits (P1)
Scanned PDFs, wrong types, too large, limit reached, providers unavailable: the 055/054 messages, shown in the box; the manual sheet keeps working.

### Edge Cases
- A brief with two candidate dates or venues → Needs you, with a note.
- A city with several time zones → suggested with Check.
- Re-reading another brief replaces only the fields the organiser hasn't typed in since.

## Requirements
- **FR-001** Studio 2.0 New event sheet: the brief box appears only when the organisation's Copilot is available (global switch, a provider key, organisation switch).
- **FR-002** Input: text up to 60,000 characters or a PDF/DOCX/TXT file up to 10 MB (055 rules).
- **FR-003** Copilot answers through a structured tool: name, start date, end date, location, time zone (IANA), products, modules (key + reason), counts of speakers/sessions/FAQs/sponsors/attendees, notes. Each value has a short quote.
- **FR-004** Server-side checks: dates are YYYY-MM-DD and must be found in the brief (same day and month); end ≥ start; the location and a "found" name must appear in the brief; the time zone must be a valid IANA name and is always "Suggested"; products only `bendie`/`planner`/`both`; module keys only known optional keys. Anything else is dropped or becomes Needs you.
- **FR-005** The sheet fills its own fields with these values and shows a marker under each (Found + quote, Suggested + reason, Needs you); fields the organiser has already typed in aren't overwritten.
- **FR-006** Creation uses the existing route unchanged (draft; permissions and products checked by the database).
- **FR-007** After creation the brief's text and counts are kept in the browser tab's session storage for that event; the Overview card shows them with links; dismiss forgets them.
- **FR-008** The import window (055) offers "Use the brief from creating this event" when one is kept for the current event.
- **FR-009** Each read counts towards the monthly limit and writes one usage record (page `brief:new-event`), no text.
- **FR-010** Gate for real data as in 055 (paid plans, doc 32).

## Success Criteria
- **SC-001** A synthetic brief fills name, both dates, location, suggested time zone and products correctly, each with the right marker, in under a minute.
- **SC-002** A brief without dates leaves the dates empty and marked Needs you.
- **SC-003** After creating, the Overview card shows the brief's counts; the Speakers import reads the brief into rows.
- **SC-004** Copilot off / current layout: no change (walk-through).

## Assumptions
Test data only; the created test events are removed with the test-only clean-up tool.

## Out of scope
Generating content (descriptions, welcome text), Planner content, one-click apply of everything, undo, storing briefs on the server.
