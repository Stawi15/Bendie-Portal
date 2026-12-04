# Feature 053: Event sidebar header (Studio 2.0)

**Input:** the developer (2026-12-04): keep the "isn't set up" note where it is but make it dismissible; review the top of the event sidebar and suggest. Then "apply the header changes". Designed with `bendie-design` (scanned chrome shows only what's needed every time; detail one click away; status never colour alone).

## Requirements
- **FR-1** The "{Product} isn’t set up for this event" note has a dismiss button ("Dismiss this note"), remembered per person, event and product in this browser. A dismissed note never flashes on load.
- **FR-2** The back link names the organisation ("← Studio Test Org"). The context strip no longer repeats the organisation line, which the page breadcrumb also shows.
- **FR-3** Event name and product chips as before. The status becomes one word as a badge with an icon: Draft, Public or Ended.
- **FR-4** An ⓘ button ("Who can see this event, and your role") opens a disclosure with:
  - the visibility sentence;
  - the Planner note ("Bendie Planner ignores status") on Planner events;
  - the person's role;
  - "Change in Modules & visibility" (when they have that page).
- **FR-5** The role also shows on every page when it limits the person (anything other than Stawi admin, organisation owner or admin, or event host, organiser or admin).
- **FR-6** The area buttons lose their native tooltip. The collapsed sidebar widens on hover, so the labels show, and their accessible names are unchanged.
- **FR-7** The current layout is unchanged.
