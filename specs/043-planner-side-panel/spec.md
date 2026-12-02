# Feature Specification: Planner editing in the side panel (Studio 2.0)

**Feature Branch**: `043-planner-inspectors` | **Created**: 2026-12-02 | **Status**: Draft

**Input**: The developer, 2026-12-02: "when I want to edit Planner things it displays the floating modal instead of the side editing panel like the standard Bendie". This is the first step of the Logistics area (roadmap Phase 5). The table views come next (044). No database changes. The current layout is unchanged.

## User stories
### US1 Planner editors open in the side panel (P1)
In Studio 2.0, every add/edit form on a Bendie Planner page opens in the same side panel as Bendie's editors (docked beside the list at ≥1280 px, a sheet on smaller screens) instead of a floating dialog. That covers:
- Participants: edit, add from Bendie or the organisation;
- Flights, Hotels, Movements, Vehicles, Assign passengers;
- Tasks, Vendors, Checklist, Production, Planner agenda;
- the Planner access editor on Team & access.

Every form, field, validation message, save and delete stays exactly as it is.

**Acceptance:**
1. Opening an editor shows it in the side panel, with the list still visible on wide screens.
2. Close (✕), Escape or (on small screens) the backdrop asks before discarding unsaved input, as the dialog did.
3. Leaving the page with unsaved input in the panel asks first (the Studio 2.0 unsaved-changes guard).
4. Saving or cancelling closes the panel as before.
5. A confirmation (e.g. delete) still appears above the panel.

### US2 Unchanged where it should be (P1)
The current layout keeps its dialogs. Spreadsheet import keeps its own wide dialog. Bendie pages are unaffected.

## Requirements
- **FR-001:** One switch: `FormModal` renders in the side panel when a `FormPresentation mode="panel"` is set above it, and as today otherwise.
- **FR-002:** The Studio 2.0 event workspace sets panel mode only on Bendie Planner pages (Planner sections, and Team & access).
- **FR-003:** Discard protection keeps today's behaviour (any typing marks the form changed; search boxes marked `data-ignore-dirty` don't); panel mode also registers with `useDirtyGuard` while open.
- **FR-004:** No form component changes; no API or database changes.

## Success criteria
- **SC-001:** All 13 Planner editors open in the side panel in Studio 2.0.
- **SC-002:** No editor behaviour changes (same saves, same messages).
- **SC-003:** The current layout is unchanged (walk-through).
