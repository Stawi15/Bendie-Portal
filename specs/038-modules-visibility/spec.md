# Feature Specification: Modules, Visibility and Event Details (Studio 2.0 Setup, part 1)

**Feature Branch**: `038-modules-visibility` | **Created**: 2026-12-02 | **Status**: Draft

**Input**: Phase 5 Setup (roadmap doc 36, 036 Setup), split by the developer on 2026-12-02. Part 1 is the Modules and visibility page plus Event details; part 2 (039) is App appearance and Wording.

The developer's notes:
- modules are unclear in the current app;
- the experience should feel like one journey;
- Networking mode, Interests enabled and In-house event need polish (the audience presets of `context/updatedmobilefeatures.md` §1f).

No database changes. The current layout is unchanged.

## User stories

### US1 See and change what's in the event, in one place (P1)
On one **Modules and visibility** page, an organiser sees each module with three things side by side:
- **In Studio:** does the team work on it?
- **In the attendee app:**
  - a toggle where the app has one;
  - otherwise the rule, in words ("Always in the app menu", "In the app's bottom bar", "Follows Networking mode", "Planner only, not in the app").
- **Status:** from readiness, e.g. "3 FAQs" or "Not started".
- **Open:** a link to the module's page.

Changes are collected, a plain summary shows what will happen before saving, and one Save applies them.

**Acceptance:**
1. Modules are grouped by today's categories (Attendee experience, Information and content, Photos and media, Travel and logistics, Event operations); Planner modules appear only for Planner events.
2. "Always included" modules are shown ticked and locked, with the reason.
3. Before saving, the summary lists each change in words, for example:
   - "Adds FAQs to Studio (under Content)"
   - "Hides Expo from attendees in the app"
   - "Readiness will count FAQs as recommended"
4. Save writes the module choice, the hidden app items and the chat switch together. A refusal keeps the changes and shows today's message ("Only the event's hosts, organisers or admins can change its modules.").
5. Leaving with unsaved changes asks first. Hiding never deletes data, and the page says so.
6. After saving, the sidebar updates straight away (as the current Manage modules dialog does).

### US2 Who can see the event (P1)
At the top of that page, the event's status is explained in plain words:

| Status | Who can see the event |
|---|---|
| Draft | Only your team; attendees can't see it |
| Published | Attendees with access can see it in the app |
| Active | Live |
| Completed | Ended |
| Archived | Hidden from the lists |

Changing it asks for confirmation that names the consequence.

### US3 Clear event details (P1)
An **Event details** page (Studio 2.0) groups the event's basics into sections:
- **Event:** name, address slug, type, attendee limit, description.
- **When and where:** location, time zone, start and end, with today's time-zone behaviour.
- **Who's coming:** an **audience preset** (External conference, Internal, Teambuilding in-house, Teambuilding outbound, Custom) that sets Event type, Networking mode and Interests together. Each field says what it changes in the app; In-house explains it switches "Organisation name" to "Department / business unit" in the interests form.

There is one save bar with an unsaved-changes guard, and today's validation and messages. The app-menu checkboxes and the Chats switch move to Modules and visibility (US1). After saving: "Saved — next: App appearance".

### US4 One journey (P2)
- The Studio 2.0 sidebar's "Manage modules" opens the Modules and visibility page.
- Setup pages show the next step after saving.
- The current layout keeps the Manage modules dialog and the Basics page.

## Requirements
- **FR-001:** v2 only; v1 unchanged. The route for the new page exists in both layouts, but only v2 links to it.
- **FR-002:** Module rules come from `eventModules.ts`, unchanged: categories, always-included, products, markers and preserving other products' choices.
- **FR-003:** The app-visibility mapping is defined once:

| Module | App setting |
|---|---|
| excursions | `excursions` |
| expo | `expo` |
| news | `news` |
| games | `interactives` |
| event-photos | `event_photos` |
| files | `files` |
| info-center | `info` |
| networking | follows `networking_mode` |
| agenda, emergency | always in the menu |
| gallery, faqs | always in the bottom bar |

Feedback and Chats have no module, so they appear as "App-only items".
- **FR-004:** Status comes from the readiness report (034), so it agrees with the Overview.
- **FR-005:** Status changes go through a confirmation; permissions are unchanged (the database decides).
- **FR-006:** The audience presets match §1f exactly; Custom keeps whatever values are set.
- **FR-007:** Studio 2.0 tokens and badges, keyboard access, phone width, the copy standard.

## Success criteria
- **SC-001:** One page answers "what's in Studio, what attendees see, and how far along each part is" for every module.
- **SC-002:** Before every save, the organiser sees in words what will change.
- **SC-003:** The current layout is unchanged (walk-through).
- **SC-004:** The three networking fields are set by one preset choice, with their effects explained.
