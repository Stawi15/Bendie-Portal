# Feature 053: Event sidebar header (Studio 2.0)

**Input:** the developer (2026-12-04): keep the "isn't set up" note where it is but make it dismissible; review the top of the event sidebar and suggest. Then "apply the header changes". Designed with `bendie-design` (scanned chrome shows only what's needed every time; detail one click away; status never colour alone).

## Requirements
- **FR-1** The "{Product} isn’t set up for this event" note has a dismiss button ("Dismiss this note"), remembered per person, event and product in this browser. A dismissed note never flashes on load.
- **FR-2** The back link names the organisation ("← Studio Test Org"). The context strip no longer repeats the organisation line, which the page breadcrumb also shows.
- **FR-3** Event name and product chips as before. The visibility sentence ("Draft · not public. Event members see changes…", plus the Planner note on Planner events) is **always shown as plain text**. Developer feedback (2026-12-04): the first version's "Draft" badge was too big for its row, and hiding the sentence behind an ⓘ button didn't look right, so both were removed.
- **FR-5** **Role** (developer request): shown for everyone at the bottom of the header, as a label like the product chips. It's neutral grey (border, `bg-surface-container-low`) with a person icon, so it can't be mistaken for a product chip or a Planner tag.
- **FR-5b** **More pages** (developer request: people may want more after setting up, but the choices sit in Modules & visibility):
  - at the end of the menu, one quiet line "+ N more pages you can turn on", linking to Modules & visibility;
  - it shows only when the event's module choice hides optional pages, and only for people who have that page;
  - it sits with the "isn’t set up" note but isn't part of it, so dismissing the note never hides the way to add pages.
- **FR-6** The area buttons lose their native tooltip. The collapsed sidebar widens on hover, so the labels show, and their accessible names are unchanged.
- **FR-7** The current layout is unchanged.
