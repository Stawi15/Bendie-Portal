# Feature Specification: 071 Retire the old layout

**Feature Branch**: `071-retire-old-layout`

**Created**: 2026-12-16

**Status**: Draft

**Input**: The architect blueprint was confirmed by the developer on 2026-12-16. No organisation uses Bendie Studio today, because the old design wasn't selling, and the team has approved the Studio 2.0 layout. Make it the only layout for everyone, and remove the old layout, the way to switch between them and the per-organisation switch that decided who could use the new one. Call the product Bendie Studio in everything users see.

## Context

- **Two layouts today:**
  - **The old layout** (top header and tab bar) is the default for everyone.
  - **The new layout** (Studio 2.0: sidebar, tables with side inspectors, Overview readiness, Guided build, command palette, Copilot) is opt-in per browser, through "Try the new layout" in the account menu. It's only for platform admins and for members of organisations whose Studio 2.0 switch is on. Members of other organisations are sent back to the old layout.
- **Parity audit (2026-12-16):**
  - **Nothing exists only in the old layout.** The 15 redesigned pages cover every old-layout feature, and the new layout adds export, document import, Guided build, readiness and the Copilot.
  - **Some pages were never redesigned** and look the same in both layouts: Activities, Excursions, Networking, Games, Notifications, the event Activity log, Planner link & sync, Planner agenda and Production, Planner overview, Attendees, Attendee travel, Settings, the Bin, the Events lists and the platform admin pages.
- **Two separate switches:** the Copilot has its own per-organisation switch, separate from the Studio 2.0 switch. Nothing in the Copilot depends on the Studio 2.0 switch.
- **Production:** the Studio 2.0 switch's database setup is migration 1 of the production runbook and hasn't been applied there.

## User Scenarios & Testing *(mandatory)*

### User Story 1: everyone works in the one layout (Priority: P1)

Any signed-in person, in any organisation, opens Bendie Studio and works in the new layout, with no choice to make and no way to end up in the old one.

**Why this priority**: this is the product being sold. Today, organisation members only see it if a platform admin has turned their organisation's switch on and they have also opted in.

**Independent Test**: sign in on TEST as an organisation admin of an organisation whose Studio 2.0 switch is off, as a member, and as a platform admin. Each sees the new layout on every page, from organisation Home through every event page.

**Acceptance Scenarios**:

1. **Given** an organisation whose Studio 2.0 switch was never turned on, **When** its admin signs in, **Then** they see the new layout (sidebar, Overview readiness), not the old header and tab bar.
2. **Given** a browser that had chosen "Back to the current layout", **When** the person opens Bendie Studio, **Then** they see the new layout. The earlier choice has no effect.
3. **Given** any page address with `?shell=v1`, **When** it is opened, **Then** the new layout is shown.
4. **Given** the account menu, **When** it is opened, **Then** there is no option to switch layout.
5. **Given** any page that was never redesigned (for example Activities or Settings), **When** it is opened, **Then** it works as it does today inside the new layout.

---

### User Story 2: no trace of a second layout or a pilot (Priority: P1)

Nothing on screen refers to another layout, to a "2.0" version or to a pilot. The product is called Bendie Studio.

**Why this priority**: clients who never saw the old design shouldn't be told about it, or invited to "switch back" to it.

**Independent Test**: walk through every page, the account menu, the guided tour, organisation Settings and the platform admin's organisation pages, and look for "Studio 2.0", "current layout", "new layout", "switch back" and the pilot invitation.

**Acceptance Scenarios**:

1. **Given** the Everyone, Team & access, Run of show and Modules & visibility pages, **When** opened, **Then** there's no note saying "This page is part of Studio 2.0. In the current layout…".
2. **Given** the guided tour, **When** started or replayed, **Then** it is called "Welcome to Bendie Studio" (replay label "Take the tour"), and it has no "Switch back any time" step.
3. **Given** an organisation member on organisation Home, **When** the page loads, **Then** no "Studio 2.0 is ready" invitation is shown.
4. **Given** organisation Settings, **When** opened, **Then** the section about the AI is headed for the Copilot only, with no Studio 2.0 row. The Copilot card no longer says "Studio 2.0 event pages".

---

### User Story 3: platform admins have nothing layout-related to manage (Priority: P2)

The platform admin's Organisations list and organisation page no longer offer a Studio 2.0 switch. The Copilot switch stays exactly as it is.

**Why this priority**: a switch that no longer does anything would mislead the admins who run the pilot.

**Independent Test**: as a platform admin, open the Organisations list and an organisation's page. Check there's no Studio 2.0 column or switch, and the Copilot switch still works.

**Acceptance Scenarios**:

1. **Given** the platform Organisations list, **When** opened, **Then** there is no Studio 2.0 column, and the Copilot column remains.
2. **Given** an organisation's admin page, **When** opened, **Then** there is no Studio 2.0 switch, and turning the Copilot switch on or off still works.

---

### User Story 4: the old layout is gone from the product (Priority: P2)

Once the app works in the one layout, everything that only served the old layout is deleted, so later work has one version of each page to change.

**Why this priority**: there are no users to protect, and leaving roughly 4,300 lines of unreachable old-layout code means every later change has to step around it. It comes after Stories 1–3 so the single-layout app can be checked before anything is deleted.

**Independent Test**: the project's checks (type check, unit tests, build) pass, a search finds no remaining code path that renders the old layout, and the same walk-through as Story 1 shows no change in behaviour.

**Acceptance Scenarios**:

1. **Given** the deletion is done, **When** every page from Story 1's walk-through is opened again, **Then** each looks and works exactly as it did after Stories 1–3.
2. **Given** the codebase, **When** searched, **Then** no page or component still chooses between two layouts, and no page component exists only for the old layout.

### Edge Cases

- **A saved bookmark** to an old-layout-only address (for example the old Theme or Hero page): it opens the matching new-layout page, as those addresses already do in the new layout today.
- **The Studio 2.0 switch can't be read** (a database error): there's nothing left to read, so this failure can no longer affect what anyone sees.
- **A person with no organisation:** they get today's "no access" and "no product" pages, unchanged.
- **Planner-only events, and Planner still provisioning:** the new layout's existing handling applies, unchanged.
- **Automated browser checks and walk-throughs that add `?shell=v2`** keep working, because the parameter is ignored.
- **A stale old-layout choice in the browser:** it's ignored and not cleared. It expires within a year.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Every signed-in person in every organisation MUST see the new layout on every page. No setting, saved browser choice or page address may show the old layout.
- **FR-002**: The account menu MUST NOT offer a layout switch. Browser layout choices and the `shell` page-address option MUST be ignored.
- **FR-003**: The per-organisation Studio 2.0 switch MUST be removed from what users see and from what decides the layout:
  - the organisation-home invitation;
  - the platform admin's Organisations-list column and organisation-page switch;
  - the organisation Settings row;
  - the rule that sends members of organisations without the switch back to the old layout.
- **FR-004**: The Copilot's own per-organisation switch, its limits and its behaviour MUST stay unchanged.
- **FR-005**: User-facing text MUST NOT refer to another layout, a "2.0" version or a pilot:
  - remove the four "This page is part of Studio 2.0. In the current layout…" notes;
  - the guided tour MUST be called "Welcome to Bendie Studio" (replay label "Take the tour") and MUST NOT include the "Switch back any time" step;
  - the Copilot card and the organisation Settings heading MUST NOT say "Studio 2.0".
- **FR-006**: Pages that were never redesigned MUST keep working as they do today inside the new layout.
- **FR-007**: Where a page behaves slightly differently in the two layouts, the new layout's behaviour MUST be kept. Examples: export buttons, readiness on event lists, the Planner team access link, the Modules & visibility page instead of the Manage modules dialog, and document reading in import windows.
- **FR-008**: After the single-layout change is checked in the browser, every part of the product that only served the old layout MUST be removed: its page versions, event workspace, header parts, layout switching and tests. Behaviour must not change (Story 4).
- **FR-009**: The production runbook MUST no longer list the Studio 2.0 switch's migration. Five migrations remain, in their existing order. The migration file stays in the repository as history, and the TEST table stays.
- **FR-010**: Project documents that describe the two layouts MUST be updated to describe one:
  - the pilot session guide;
  - the architecture overview;
  - the progress tracker;
  - the UI registry, retiring the old-layout patterns.

  Design history in earlier specs and code comments that name "Studio 2.0" stays.
- **FR-011**: The demo-organisation seed tool MUST stop writing the Studio 2.0 switch.

### Key Entities

- **Layout choice (browser):** the saved "current / new layout" preference. It is no longer read.
- **Studio 2.0 switch (per organisation):** it no longer exists in the product. Its TEST table remains, unused.
- **Copilot switch (per organisation):** unchanged.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a walk-through on TEST as an organisation admin, a member and a platform admin, 100% of pages show the new layout. That covers organisation Home, People, Teams, Library, Activity, Settings, the Bin, every event page in the event sidebar and the platform admin pages. This includes an organisation whose Studio 2.0 switch was off, and a browser holding the old-layout choice.
- **SC-002**: Searching every screen in that walk-through, plus the account menu, the guided tour and Settings, finds 0 mentions of "Studio 2.0", "current layout", "new layout", "switch back" or the pilot invitation.
- **SC-003**: 0 places remain where the product chooses between two layouts, and 0 page components exist only for the old layout.
- **SC-004**: The walk-through after the deletion matches the one before it on every page, with no new page errors.
- **SC-005**: The project's checks all pass: the type check, every unit test and the production build.

## Assumptions

- No organisation needs the old layout during the pilot. The developer confirmed no one uses Studio today.
- Platform admins, organisation admins and members keep exactly their current permissions. Only the layout changes.
- Pages that were never redesigned are not redesigned here. That's a separate, later feature.
- The Studio 2.0 switch's TEST table is left in place. Dropping it would need a migration, which is out of scope.
- Old-layout browser choices are not actively cleared. They're harmless and expire within a year.
- Internal names, code comments and earlier specs that say "Studio 2.0" are design history and are not renamed.
- The work is done in two steps on one branch: the single layout first, browser-checked, then the deletion.
