# Feature Specification: Logistics tables (Studio 2.0)

**Feature Branch**: `044-logistics-tables` | **Created**: 2026-12-02 | **Status**: In progress (044a merged; 044b)

**Input**: Roadmap Phase 5, Logistics. It follows 043, which moved every Planner editor into the side panel; the developer said "start 044". Today's inline behaviour is kept (brownfield rule), so 044 is split by how much each list carries:
- **044a** Participants with travel per person;
- **044b** Vendors and Checklist (stage ticks, inline notes);
- **044c** Tasks (status changes saved together, self-assignee updates).

No database or API changes. The current layout is unchanged.

## 044a User story — Participants and their travel (P1)
In Studio 2.0, Participants is a Studio 2.0 table:
- columns: name (with title, gender and a "Bendie attendee" badge on an exact email match, as today), contact, **travel** (flight, hotel, transport as status badges with today's "Add flight / Add hotel" links), passport, dietary needs;
- sort, search (name, email, phone), and **travel-gap filters**: No flight, No hotel, No transport;
- a list on phones; the participant open in the side-panel editor is highlighted; Remove as today.

Data, permissions and every action are today's (the page still owns loading and saving).

**Acceptance:**
1. Rows match today's list.
2. "No flight" shows exactly the participants without a flight.
3. Clicking a row opens today's editor in the side panel, with the row highlighted.
4. Viewers (no manage right) see the table without Edit or Remove.

## 044b User story — Vendors and Checklist (P1)
In Studio 2.0, Vendors and Checklist are Studio 2.0 tables:
- Vendors: item and category, quantity, **Packed / Loaded / On-site** ticks. Checklist: item and category, quantity/spec, day, owner, **Sourced / On-site** ticks.
- Each tick shows today's "when · who" line and saves as today. Notes are edited inline with Save / Cancel, as today.
- "Still to do" filters (Not packed, Not loaded, Not on-site; Not sourced, Not on-site) and search.
- A row opens today's editor in the side panel, highlighted and kept in the address (`?item=`). Delete as today. A list on phones.

**Acceptance:** ticking Packed saves and shows who and when; "Not packed" then hides the item; notes save inline; a refresh reopens the open item.

## 044c User story — Tasks (P1)
In Studio 2.0, Tasks is a Studio 2.0 table:
- columns: task (category · code), status, priority, due, assignee;
- today's filters (status, priority, assignee), plus search;
- **today's inline behaviour**: managers change statuses in the row and they are held as "Unsaved" until "Save N changes" sends them together, with failed rows marked; a self-assignee updates their own status and remarks in the row;
- unsaved status changes are also protected by the Studio 2.0 unsaved-changes guard (today: only on browser close);
- a row opens today's editor in the side panel, highlighted and kept in the address (`?task=`); Delete as today; a list on phones.

## 044d User story — Flights and Hotels on the Logistics page (P1)
In Studio 2.0, the Flights and Hotels tabs are Studio 2.0 tables:
- Flights: one row per participant leg (never merged), with participant, leg (Arrival/Departure badge), flight code · route, date, times, and the **Confirmed** tick inline as today. Filters: Arrivals, Departures, Not confirmed. Search by participant or flight.
- Hotels: one row per booking, with participant, stay (Booked / **Pending** when a required stay has no hotel / Not required), hotel · room, dates, nights. Filters: Needs a hotel, Not required. Search.
- A row opens today's editor in the side panel, highlighted and kept in the address (`?flight=` / `?booking=`; the page's own `?participant=` "add for this participant" link and `?view=` are unchanged). Delete as today. A list on phones.
- Ground transport (movements → vehicles → passengers) keeps today's view; it becomes the planned board (roadmap) later.

## Requirements
- **FR-001:** The page swaps its list component by layout; same props, plus the open row.
- **FR-002:** Travel gaps read today's per-participant logistics summary; nothing is inferred.
- **FR-003:** Studio 2.0 table patterns, tokens and badges.

## Success criteria
- **SC-001:** Participants without a flight can be found in one click.
- **SC-002:** The current layout is unchanged (walk-through).
