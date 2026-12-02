# Feature Specification: People — "Everyone" (Studio 2.0)

**Feature Branch**: `041-people-everyone` | **Created**: 2026-12-02 | **Status**: Draft

**Input**: Roadmap Phase 5, People (doc 17 "Everyone", doc 19 J4). People was split on 2026-12-02 (developer: "proceed with the next steps", taking recommendations):
- **041** is the read-only Everyone list and inspector;
- **042** is Team & access as its own page, plus the Planner access column, which needs a new list read of Planner permissions;
- bulk actions come later.

Doc 17 decision: read across both products, and write only through each owning page. No database changes. The current layout is unchanged.

## User stories
### US1 One list of everyone (P1)
On **Everyone** (the first entry under People in Studio 2.0), an organiser sees one row per person:
- **Name** and **email**.
- **Role** (Host, Organiser, Attendee…). Planner-only people show "Not in the app".
- **App access:** In the app with its set-up status (Ready, Setting up, Not started), or "—".
- **Participant** (Planner events only): Linked, or "Not linked" when there is no exact email match. Never guessed.
- **Travel** (Planner events only): flights (Arrival + Departure, Arrival only, Departure only, None) and hotel (Booked, Not needed, None).

It has search (name or email) and filters: App access only, Participants only, both, "Not linked", and "No flight". Bendie-only events show only the app columns.

**Acceptance:**
1. One row per person.
2. An attendee whose email exactly matches a Planner participant (ignoring case) is one row with both.
3. A participant with no email is its own row, "Not linked".
4. A failed or denied Planner read leaves the app columns working, with a short note.

### US2 See a person and go to the right place (P1)
Opening a row shows a side panel with **Profile** (name, email, phone, job title), **App access** (role, set-up status) and **Participant and travel** (linked or not, flight legs, hotel, transport).

Each section links to the owning page to make changes: Attendees & access, or Participants. It is read-only; no writes. The address keeps the open person (`?person=`).

### US3 Part of the People journey (P2)
Everyone is listed first under People in the Studio 2.0 sidebar, with a breadcrumb. The current layout has no new entry.

## Requirements
- **FR-001:** v2 only; no new API route; reads reuse today's queries and routes: `event_members` + `get_event_member_contacts`, `/planner-people`, `/planner-logistics/{flights,hotels,ground-transport/movements}`.
- **FR-002:** Matching uses exact, case-insensitive email (today's "safe matching" rule, `plannerParticipantMatching.ts`).
- **FR-003:** Planner columns appear only when the event has Planner and the read succeeds. Otherwise there's a note ("Planner details aren't available to you" / "couldn't be loaded").
- **FR-004:** Studio 2.0 table and inspector patterns; phone list; keyboard access; loading, empty and error states.

## Success criteria
- **SC-001:** On a Bendie + Planner event, every attendee and participant appears exactly once.
- **SC-002:** No guessed links: every "Linked" row has the same email on both sides.
- **SC-003:** The current layout is unchanged (walk-through).
