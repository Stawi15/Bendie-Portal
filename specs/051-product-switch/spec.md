# Feature 051: Product switch in Studio 2.0

**Input:** the developer asked (2026-12-04):
- "build 051" (one product switch in the top bar; it shows the product on event pages and works on phones);
- "if an event doesn't have Planner and a user presses the Bendie Planner switch, it should say something instead of being quiet";
- "use the skills downloaded … so everything fits well" (`bendie-design`: HIG feedback and popovers, the registry's product-colour rule, reuse don't fork).

**Before** (investigation, 2026-12-04): Studio 2.0 had the switch only in the organisation sidebar, a read-only product chip in the top bar, nothing on event pages, two product controls on the Home, and the phone version inside the menu drawer. In an event without the product, pressing it quietly left for that product's events list.

## Requirements
- **FR-1** One switch, in the Studio 2.0 top bar after the logo, on organisation and event pages. Phones get the built-in icon menu ("Switch product") in the top bar. The organisation sidebar no longer has its own copy.
- **FR-2** **What it shows on event pages:**
  - Planner pages (Participants, Logistics, Run of show, Team & access…) → Bendie Planner;
  - attendee-app pages → Bendie;
  - event-wide pages (Overview, Everyone, Activity Log, Modules & visibility, the Planner link page) → neither.
  - The line under the header follows the same rule.
- **FR-3** **The Home has one control:** its own All / Bendie / Bendie Planner filter, so the switch isn't shown there.
- **FR-4** In an event without the chosen product, pressing it shows an explanation attached to the switch: "{Product} isn’t set up for {event}", what the product adds, and that a Stawi admin can add it from the organisation's admin page. The choices are **Go to {Product} events** or **Stay here**. Escape or an outside click closes it, focus moves into it and then returns, and it's a labelled dialog.
- **FR-5** **When the event has the product,** pressing it goes to that product's start page in the event, as today. Organisation pages switch as today. Every navigation asks first if there are unsaved changes.
- **FR-6** The current layout is unchanged: `HeaderProductSwitcher` only gains optional `selected` and `onSwitch` settings.
