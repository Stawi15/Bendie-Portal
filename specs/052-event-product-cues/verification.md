# Verification: 052 Product cues inside an event

Designed with `bendie-design`:
- one control per job;
- colour never alone (chips and tags carry words);
- the product colour is only a marker;
- HIG: say why something isn't available;
- `/imprint`: the registry is updated.

## Static
tsc and lint clean; vitest 296 (+2 in `productSwitchV2.test.ts`); `next build` passes.

## Browser (`evidence/checks-052.json`): 18/18
- **Both-product event ("tester"):**
  - no top-bar switch;
  - both labelled chips;
  - "Planner" tags on menu items;
  - no "not set up" note;
  - the orange header line on a Planner page.
- **As the Stawi admin:** the footer's "Bendie Planner" item is gone. "Planner link & sync" (link icon) is under Setup, opens the link & sync page with that breadcrumb, and the palette lists it.
- **As the org admin:** it isn't offered, as before (the page is platform-admin only, `useEventWorkspace`).
- **Bendie-only event (Summit):** no switch; the note "Bendie Planner isn’t set up for this event. A Stawi admin can add it from the organisation’s admin page."; no "Planner" tags.
- **Organisation pages:** the Events page keeps the switch; the Home has none.
- **Phone:** no switch in an event's top bar; the menu drawer shows the note, with no sideways scroll.
- Current layout unchanged. No page errors.

Test-script notes:
- The link & sync page is platform-admin only, so those checks run as the Stawi admin.
- The Stawi admin created "tester", so Guided build is on by default and replaces the menu; the script switches it off first.

## Walk-through (~6 min per layout), against 051
- **Current layout:** no differences.
- **Studio 2.0:** one: the Summit's Planner agenda address (not available on a Bendie-only event) was captured before its redirect. Checked directly 3 times: it redirects to the Overview each time.
