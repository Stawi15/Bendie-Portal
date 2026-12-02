# Feature Specification: Media in Studio 2.0 (Gallery, Event photos, Files)

**Feature Branch**: `037-media` | **Created**: 2026-12-02 | **Status**: Draft

**Input**: Phase 5 Content area, second part (roadmap doc 36; doc 17 Content › Media). Developer decisions 2026-12-02:
- **Gallery:** a photo grid with Visible / Hidden / All and search; selecting a photo opens it large in the side panel, with Hide/Unhide and Delete where allowed.
- **Event photos:** the same grid, with ↑/↓ order, feature from the card or the panel, and add/edit in the panel with the image library.
- **Files:** a table with search and a type filter, a drag-and-drop upload area, and Open / Copy link / Delete. Same-name uploads ask before replacing (Studio 2.0 only).
- **Building:** one domain module per page, a shared grid component, today's pages kept in the current layout, no database changes.
- **Out of scope:** bulk actions, drag-to-reorder, Engagement.
- **Developer consideration:** the experience should feel like one journey; empty states and saves point to the next step.

## User stories and acceptance

### US1 Moderate attendee photos (P1)
Organisers see attendees' posts as a grid, filter Visible / Hidden / All, and search by poster or caption. Opening a post shows it large with the poster, likes, posted time and caption. Hide/Unhide and Delete appear only where today's rule allows (Stawi admins, or the poster), with today's messages and confirmation.
- Given hidden posts, the Hidden filter shows them, marked "Hidden" with icon and text.
- Given a refused action, today's server message is shown.
- Given no posts, an empty state explains attendees post from the app.

### US2 Curate event photos (P1)
Organisers see their curated photos in saved order, add and edit them in the panel (image from upload or the organisation library, caption, Featured), feature or unfeature from the card, and move photos up or down.
- An image is required (today's message).
- New photos go to the end.
- ↑/↓ is hidden while searching.

### US3 Share files (P1)
Organisers see files in a table (name, type, size, updated), search by name, filter by type, and upload with the button or by dropping files on the page. They can open a file, copy a link (valid for one hour) and delete one (with confirmation).
- An upload with the name of an existing file asks "Replace …?" first; cancelling skips that file.
- Uploads show progress and the result per file.

### US4 Same protections and layout rules (P1)
- Item addresses: `?post=`, `?photo=`.
- The panel docks beside the list on wide screens and becomes a sheet on smaller ones.
- Event photo edits are guarded against leaving with unsaved changes.
- Keyboard: cards and rows open with Enter, and there is a visible focus ring.
- Phone width: two-column grid, list mode for the table, no sideways scrolling.
- The current layout's three pages are unchanged.

## Requirements
- **FR-001:** v2 uses the new pages; v1 is unchanged; each page's reads and writes go through one domain module used by both.
- **FR-002:** Gallery keeps today's route, permissions (`canModerate` or own post), confirmations and messages.
- **FR-003:** Event photos keep today's fields, validation, Featured and order; the image library opens from the panel.
- **FR-004:** Files keep today's bucket, folder (`<org>/<event>`), name sanitising, 1-hour links and delete confirmation. A same-name upload asks before replacing (v2).
- **FR-005:** A shared grid component: keyboard-openable cards, a selected state, and 2/3/4 columns by width.
- **FR-006:** Studio 2.0 tokens and status badges (icon and text); copy standard.

## Success criteria
- **SC-001:** Every current capability of the three pages works in v2.
- **SC-002:** The v1 walk-through shows no access differences and data-only screenshot differences.
- **SC-003:** At 390 px, nothing is clipped and there is no sideways scrolling.
- **SC-004:** No file is replaced without confirmation in v2.

## Assumptions
- The gallery stays read and moderated through the existing service-role route (Feature 028); no permission changes.
- The test data may have no gallery posts. Browser checks then cover the empty state and the rules through unit tests.
