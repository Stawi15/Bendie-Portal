# Verification: 053 Event sidebar header

Designed with `bendie-design`, then adjusted to developer feedback (2026-12-04): the first version's "Draft" badge was too big for its row, and the ⓘ disclosure didn't look right. The visibility sentence is now always shown as plain text. `/imprint`: the UI registry is updated.

## Static
tsc and lint clean; vitest 297 (+1 in `workspaceContext.test.ts`; the badge rule was removed with the badge); `next build` passes.

## Browser (`evidence/checks-053.json`): 13/13
- The back link names the organisation ("Studio Test Org"); the header has no separate organisation line.
- Product chip and the visibility sentence ("Draft · not public…") always shown; no badge, no buttons in the header.
- Org admin (owner): no role line. Event staff: "Your role: Event staff".
- Both-product event: "Applies to the attendee app (Bendie Planner ignores status)" is shown.
- Area buttons have no duplicate tooltip.
- **The "isn’t set up" note:** shows with a dismiss button; Dismiss hides it; still hidden after a reload.
- Phone drawer: the header fits, no sideways scroll. Current layout unchanged. No page errors.

## Walk-through (~6 min per layout), against 052
- **Current layout:** no differences.
- **Studio 2.0:**
  - the Summit's Planner agenda address now shows its redirect to the Overview (the 052 run caught it mid-redirect);
  - two pages were captured mid-load.
