# Verification: 051 Product switch in Studio 2.0

Design: worked to the `bendie-design` skill:
- HIG feedback ("when a command can't be carried out, say so and say why");
- popover guidance (small, anchored, closes on an outside click; Escape; focus moves in and returns);
- the registry's product-colour rule (colour only on the selected segment and the header line, always with a label);
- reuse, not fork (`HeaderProductSwitcher` gains optional `selected` / `onSwitch`).

`/imprint`: the UI registry is updated.

## Static
tsc and lint clean; vitest 294 (+3 in `src/lib/productSwitchV2.test.ts`); `next build` passes.

## Browser (`evidence/checks-051.json`): 18/18
- **Placement:** the switch is in the top bar, not the sidebar.
- **Selection:** Events → Bendie; the Home has no switch (its filter is the one control); a Planner page in an event → Bendie Planner with the orange line; an attendee-app page → Bendie with the blue line; the event Overview → neither.
- **Event with Planner:** Bendie Planner opens Planner Overview.
- **Event without Planner (the Summit):** the explanation "Bendie Planner isn’t set up for Studio Test Summit 2027", what Planner adds and who can add it, with Stay here / Go to Planner events on one line. Focus moves in; Escape closes it and you stay on the page; "Go to Planner events" opens the Planner events list.
- **Phone:** "Switch product" is in the top bar on event pages; the same explanation fits the screen; the top bar's Settings icon is hidden (Settings is in the menu drawer). It's still shown at 768 and 1440 px.
- **Current layout:** unchanged (its switch navigates as before). No page errors.

Found and fixed during checks:
- The explanation overflowed a phone screen when attached to the switch icon. On phones it now spans the screen with 16 px margins.
- The phone Settings rule first used `max-sm:`, which this project's custom raw screen sizes disable. It's now hidden by default and shown from `sm`.
- The two choices wrapped; the label is shorter and the message wider (sm:w-96).

## Walk-through (~6 min per layout), against 050
- **Current layout:** one page captured mid-load.
- **Studio 2.0:** one existing console message on Files.
