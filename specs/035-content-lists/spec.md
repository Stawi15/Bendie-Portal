# Feature Specification: Content Lists in Studio 2.0

**Feature Branch**: `035-content-lists`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "Content area, first Phase 5 feature (roadmap docs/bendie-revamp/36 Phase 5, 037 Content; doc 17 Content area). Architect decisions confirmed by the developer 2026-12-01: move the five list pages — FAQs, News, Expo, Info centre (support contacts and the welcome message) and Emergency (contacts and safety images) — to the Studio 2.0 table and side inspector, reusing the 031/033 pieces; keep display order with ↑/↓ on rows when the list is in saved order (hidden while sorted or filtered); keep today's rules for 'shown on every event' rows and mark them with an 'All events' badge; one tested domain module per content type and a thin page each; current layout unchanged; no database changes; import keeps working. Media (Gallery, Event photos, Files) and Engagement (Games, Notifications) are later features."

## Context

The Content area holds what attendees read in the app: FAQs, news, the expo directory, the info centre and emergency information. Today each page is a list with its own pop-up form, with no protection for unsaved work and no way to link to an item. Several use a typed "display order" number to set the order the app shows.

This feature moves these five pages to the Studio 2.0 list pattern already used by Speakers and Agenda: a table to scan, search, sort and filter, and a side inspector to view and edit one item without leaving the list. The current layout keeps today's pages.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Manage FAQs (Priority: P1)

An organiser sees all FAQs in a table grouped by section, searches them, opens one in the inspector to edit the section, question and answer, adds new ones (optionally straight into a section) and deletes them. Within a section they move a question up or down to set the order the app shows.

**Why this priority**: FAQs are the most used content page and the template for the others.

**Independent Test**: Search, filter by section, add an FAQ to a section, edit, move up/down, delete, import the template.

**Acceptance Scenarios**:

1. **Given** FAQs, **Then** the table lists them by section, then saved order, with the question, section and a short answer preview, and a count of questions and sections.
2. **Given** a question is opened, **Then** the inspector shows section (with suggestions from existing sections), question and answer, with today's required-field messages.
3. **Given** the list is in saved order (no sort, filter or search), **When** the organiser moves a question up or down, **Then** its position changes within its section and the app shows the new order; the controls are hidden while the list is sorted, filtered or searched.
4. **Given** a new FAQ, **Then** it goes to the end of its section.
5. **Given** the spreadsheet import, **Then** it works as today.

---

### User Story 2 - Manage news (Priority: P1)

The organiser sees articles newest first with image, title, featured and "All events" badges and themes; opens one to edit every field (including image from the organisation library, themes, registration link, read time, published time, featured and "Apply to all events"); features or unfeatures an article directly from the table; adds articles with "Save and add another" (keeping the themes); and deletes them.

**Why this priority**: News is the app's main changing content.

**Independent Test**: Add an article, Save and add another, feature/unfeature from the row, edit the published time and check it doesn't shift, import.

**Acceptance Scenarios**:

1. **Given** articles, **Then** they are listed newest first; filters cover featured and "All events"; search covers title, summary and themes.
2. **Given** an article is edited and saved without changing its published time, **Then** the published time is unchanged (no time-zone shift).
3. **Given** "Apply to all events" is on, **Then** a note explains the article shows on every event and the row carries an "All events" badge.
4. **Given** Save and add another, **Then** a blank article opens with the same themes and the published time set to now.

---

### User Story 3 - Manage the expo directory (Priority: P1)

The organiser sees exhibitors and sponsors with logo, name, summary, chips, exhibitor/sponsor and "All events" badges; filters by exhibitor or sponsor; edits all fields; reorders entries; adds with Save and add another (keeping exhibitor/sponsor); and imports.

**Why this priority**: Expo is a long list where the table, filter and order help most.

**Independent Test**: Filter sponsors, add an exhibitor with Save and add another, move an entry up, edit contact email, import.

**Acceptance Scenarios**:

1. **Given** entries, **Then** they are listed in saved order with the badges; a filter shows exhibitors, sponsors or all.
2. **Given** reordering in saved order, **Then** the app shows the new order.
3. **Given** an invalid contact email in the import, **Then** today's message is shown.

---

### User Story 4 - Manage the info centre (Priority: P1)

The organiser edits the welcome message (event-specific or the shared default, with "Revert to the shared default") and the support contacts grouped as today, including choosing the one contact shown on the app's access screen, with today's checks (phone or email required; confirm before replacing the current one; the one-per-event rule).

**Why this priority**: The access-screen contact is what locked-out attendees see; it must keep its safety checks.

**Independent Test**: Edit the welcome bullets and revert; add a contact to a group; set a contact as the access-screen contact, replacing another; reorder within a group.

**Acceptance Scenarios**:

1. **Given** the info centre, **Then** the welcome message card and the contacts table are both shown; the contacts table groups by group and shows the access-screen badge.
2. **Given** a contact is set as the access-screen contact while another is, **Then** the organiser confirms the replacement and exactly one contact ends up on the access screen.
3. **Given** no access-screen contact, **Then** today's notice explains what locked-out attendees see instead.
4. **Given** the welcome message is inherited, **Then** saving creates the event's own version; reverting deletes it after confirmation.

---

### User Story 5 - Manage emergency information (Priority: P1)

The organiser manages emergency contacts (name, phone, type, location, description, image) in a table with a type filter and reorder, and safety images (image and caption) in a grid with add, edit caption, reorder and delete.

**Why this priority**: Emergency is always in the app's menu.

**Independent Test**: Add a police contact, filter by type, reorder, add a safety image and reorder it.

**Acceptance Scenarios**:

1. **Given** contacts, **Then** the table shows type (with icon and text), name, phone and location in saved order.
2. **Given** a contact without a name or phone, **Then** today's message is shown and nothing is saved.
3. **Given** safety images, **Then** they show as a grid in saved order with their captions; adding requires an image.

---

### User Story 6 - Same protections as Speakers and Agenda (Priority: P1)

Every content inspector guards unsaved changes, keeps the open item in the page address, works as a sheet on smaller screens and a list on phones. As today, the database decides who can edit: a refused save keeps what was typed and says why.

**Acceptance Scenarios**:

1. **Given** unsaved changes, **Then** every way of leaving asks first; without changes nothing asks.
2. **Given** an item open, **Then** the address identifies it; Back closes it; an unknown id shows a not-found message.
3. **Given** a save the database refuses, **Then** the typed values stay and a clear error is shown.
4. **Given** the current layout, **Then** all five pages look and behave exactly as before.

### Edge Cases

- "All events" rows edited from one event change every event; the inspector says so before saving.
- Reordering when two items share an order number: the new order is written as a clean sequence for that list or section.
- A section, group or type with one item: its ↑/↓ are disabled.
- An image URL that fails to load: a placeholder is shown, not a broken image.
- Many items (hundreds of FAQs or expo entries): the table stays responsive.
- Import with "All events": imported rows always belong to this event (as today).

## Requirements *(mandatory)*

### Functional Requirements

**General**

- **FR-001**: In the Studio 2.0 layout, FAQs, News, Expo, Info centre and Emergency MUST use the table-and-inspector pattern; in the current layout each page MUST look and behave exactly as before.
- **FR-002**: Every field, rule, message, default, import, "Save and add another" behaviour and "All events" option each page has today MUST be preserved.
- **FR-003**: Each content type's reads, writes, validation, order rules and import parsing MUST live in one domain module used by both layouts.
- **FR-004**: Inspectors MUST guard unsaved changes, keep the open item in the address (`?<item>=<id>|new`), dock beside the table on wide screens and become a sheet below; tables MUST become lists on phones.
- **FR-005**: Who can view and edit is unchanged; refusals keep typed values and show an error.

**Order**

- **FR-006**: FAQs (within a section), support contacts (within a group), expo entries, emergency contacts and safety images MUST offer move up/down when the list is in saved order, hidden while sorted, filtered or searched; a move writes a clean order for that list or section.
- **FR-007**: New items MUST go to the end of their list or section.

**Per page**

- **FR-008**: FAQs: grouped by section; section suggestions; "Add to section".
- **FR-009**: News: newest first; featured toggle on the row; filters for featured and "All events"; image from the organisation library; themes; published time edited in local time without shifting.
- **FR-010**: Expo: exhibitor/sponsor filter and badges; logo from the organisation library; chips; contact details.
- **FR-011**: Info centre: welcome message card (event-specific vs shared default, save, revert); support contacts grouped with the access-screen contact rules (phone or email required, confirm replacement, one per event, restore on failure).
- **FR-012**: Emergency: contacts table with type filter (type shown with icon and text); safety images grid with add, caption edit, reorder and delete.

**Design**

- **FR-013**: "All events" rows MUST carry an "All events" badge, and their inspector MUST say an edit affects every event.
- **FR-014**: The new UI MUST use the Studio 2.0 tokens and status badges, keyboard access with visible focus, no sideways scrolling at phone width, and the copy standard.

### Key Entities

FAQ (section, question, answer, display order) · News item (title, summary, body, themes, image, featured, registration link, read time, published time, event or all events) · Expo entry (name, summary, image, chips, intro, offering, contact, exhibitor, sponsor, event or all events, display order) · Welcome message (bullets; event-specific or shared default) · Support contact (name, email, phone, avatar, group, display order, access-screen flag) · Emergency contact (name, phone, type, description, location, image, display order) · Safety image (image, caption, display order). No schema change.

## Success Criteria *(mandatory)*

- **SC-001**: 100% of today's capabilities on the five pages work in the new layout, checked one by one.
- **SC-002**: The current layout's five pages show no change (walk-through access identical; screenshot differences data-only).
- **SC-003**: Reordering is possible on all five lists that have an order in the app, in at most 1 action per move.
- **SC-004**: Editing a news article without touching its time leaves the published time unchanged in 100% of saves.
- **SC-005**: 0 unsaved changes lost silently on any of the five inspectors.
- **SC-006**: At 390 px, 0 controls hidden and no sideways scrolling on the five pages.

## Assumptions

- The database decides who can edit, including "All events" rows; the UI shows the same actions to the same people as today.
- The current layout's News page keeps its existing time-zone bug (published time shifts on re-save outside UTC); it is fixed separately on a branch from `main`, as the developer's rule for bugs requires.
- Media and Engagement pages, and Activities/Excursions (Programme area), are later features.
