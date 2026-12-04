# Feature 052: Product cues inside an event (Studio 2.0)

**Input:** the developer asked (2026-12-04) how an event with both products should look, and whether every switch and indicator is needed. They approved the recommendation ("proceed"), designed with `bendie-design`.

## Decisions (and why)
- **No colour blend for "both".** The event shows two labelled chips ("Attendee app", "Planner"). Colour marks the product of each page (orange on Planner pages, blue on attendee-app pages, none on event-wide pages), always with a word. A blend would add an unreadable third meaning and break "never colour alone".
- **No top-bar switch inside an event.** The sidebar lists both products' pages, so the switch duplicated it. It showed nothing on the Overview and could only fail in a one-product event. It stays on organisation pages, where it scopes lists.

## Requirements
- **FR-1** The top-bar product switch shows on organisation pages only. It isn't shown on the Home (its own filter) or inside events.
- **FR-2** When the organisation has a product that the event doesn't, the event sidebar says so under the menu: "{Bendie Planner | The attendee app} isn’t set up for this event. A Stawi admin can add it from the organisation’s admin page." This replaces 051's switch message for events. It shows only while the sidebar is expanded.
- **FR-3** "Planner" tags on menu items show only when the event has both products.
- **FR-4** The footer item "Bendie Planner" (⇄) is the page that links the event to a Planner event and syncs members, agenda and travel. It becomes **"Planner link & sync"** with a link icon, under **Setup**. The palette and breadcrumbs follow.
- **FR-5** Kept as they are: the event's product chips, the header line (the page's product), and the status line ("Applies to the attendee app…").
- **FR-6** The current layout is unchanged.
- **Later (not here):** one Overview for both products, instead of Dashboard + Planner Overview.
