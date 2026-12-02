# Feature Specification: People — Team & access (Studio 2.0)

**Feature Branch**: `042-team-access` | **Created**: 2026-12-02 | **Status**: Draft

**Input**: The second half of People (doc 17: "Team & access — Planner permissions, own page; today only a panel on Planner Overview"; doc 19 J4 "Planner access" column). The developer approved it on 2026-12-02 ("start 042"). No database changes. The current layout is unchanged; Planner Overview keeps its panel.

## User stories
### US1 See who can use Bendie Planner, at a glance (P1)
**Team & access** (under People in Studio 2.0, on events with Bendie Planner) lists the event team. Columns:
- **Name** and **email**.
- **Role** (Host, Organiser, Staff…).
- **Planner access:** Off; On · <preset> (e.g. Viewer, Manager, Custom); or "Not set up yet" (never configured, showing what the defaults would be).
- **Modules:** a count of what they can view and manage.

Attendees are hidden unless "Include attendees" is ticked, as on today's panel. There is search. One request loads everyone's access; there are no per-person requests.

### US2 Change access and add people, as today (P1)
- Opening a row opens today's Planner access editor (`PlannerPermissionsModal`). After closing, the row refreshes.
- "Add team member" and "Import spreadsheet" are today's flows (`AddPeopleModal` invite mode, `CsvImportModal` with the team CSV).
- People who can't administer Planner access see today's explanation instead of the list.

### US3 Planner access on Everyone (P2)
Everyone (041) gains a **Planner access** column and a panel section for people who can administer it. For everyone else nothing changes.

## Requirements
- **FR-001:** A new read-only route, `GET /api/events/[eventId]/planner-permissions`, follows the per-person route's authorization steps 1–6 inline (the repo convention for these routes):
  - authenticate → organisation → workspace admission → Planner available → provisioning and link → `canAdministerPlannerPermissions`.
  - It reads the team with the service role, as the per-person route does, and reads all assignments in **one** Planner query.
  - It returns the same state shape as the per-person GET.
  - It never writes.
- **FR-002:** Every write uses today's routes, through today's components.
- **FR-003:** v2 only; the Planner Overview panel and v1 are unchanged.
- **FR-004:** Studio 2.0 patterns, phone list, keyboard access, and loading, empty and error states.

## Success criteria
- **SC-001:** The list shows each team member's Planner access with one request.
- **SC-002:** Access shown equals what the per-person editor shows.
- **SC-003:** A caller who can't administer Planner access gets 403 from the route and today's message on the page.
