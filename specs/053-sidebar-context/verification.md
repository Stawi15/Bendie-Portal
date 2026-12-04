# Verification: 053 Event sidebar header

Designed with `bendie-design`, then adjusted to developer feedback (2026-12-04): the first version's "Draft" badge was too big for its row, and the ⓘ disclosure didn't look right. The visibility sentence is now always shown as plain text. `/imprint`: the UI registry is updated.

## Static
tsc and lint clean (`next build` passes); vitest 299 (+2 in `eventModules.053.test.ts` for `hiddenOptionalModules`).

## Browser (`evidence/checks-053.json`): 16/16
- The back link names the organisation ("Studio Test Org"); the header has no separate organisation line.
- Product chip and the visibility sentence ("Draft · not public…") always shown; no badge, no buttons in the header.
- **Role (developer request):** a neutral grey label with a person icon at the bottom of the header, for everyone: org admin "Organisation owner", event staff "Event staff". It is 20px high, the same as the product chips.
- Both-product event: "Applies to the attendee app (Bendie Planner ignores status)" is shown.
- Area buttons have no duplicate tooltip.
- **"+ N more pages you can turn on":** shown at the end of the menu only when the event's module choice hides optional pages (tester event); not shown on the Summit (nothing hidden); it opens Modules & visibility.
- **The "isn’t set up" note:** shows with a dismiss button; Dismiss hides it; still hidden after a reload.
- Phone drawer: the header fits, no sideways scroll. Current layout unchanged. No page errors.

## Walk-through (~6 min per layout), against the first 053 run
- **Both layouts:** 252 pages each, all 200, the same 70 console errors as before (none new).
- **Current layout:** one address caught with or without `?product=bendie` (redirect timing).
- **Studio 2.0:** the tester event's Excursions and Networking now show "empty" for the org admin as they already did for the Stawi admin (the earlier run captured them before the empty message appeared).

## Found along the way (not fixed: outside 053)
The Google Fonts icon stylesheet (`src/app/layout.tsx`) loads after the app's CSS and sets `font-size: 24px` on `.material-symbols-outlined`, so every `text-[Npx]` size on an icon is ignored app-wide (all icons render at 24px; this is why the earlier Draft badge looked too big). The role icon uses an inline size. An app-wide fix (one CSS rule so size classes win) would shrink many icons to their intended sizes, so it needs its own change and a visual check.
