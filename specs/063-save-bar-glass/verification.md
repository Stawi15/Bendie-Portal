# Verification: 063 Save bar material and preview pill

Test environment (Studio Test Summit 2027, org admin), 2026-12-09. No data changed.

## Static
tsc and lint clean; `next build` passes; the compiled CSS has `.save-bar-glass` (gradient `rgb(249 249 255/55%)` → `/92%`, `blur(18px) saturate(160%)`) and both solid fallbacks.

## Browser (`evidence/checks-063.json`): 8/8
- **G1** App appearance scrolled part-way: the bar is over content and the glass is on (`save-bar-over-content-crop.png`).
- **G4** The bar sits on the scroll area's bottom edge: gap 0 px (before: a gutter's height, 24 px, with fields visible beneath it, which made it look like it floated).
- **G2** No card: radius 0, no shadow.
- **G3** Scrolled to the end: it blends into the page (no background, no blur) (`save-bar-at-end.png`).
- **P1** The preview's selected "Speakers (2)" tab is centred (`preview-pill.png`).
- **B-basics / B-terminology** Event details and Wording use the shared bar. **E0** no page errors.
- Not automated: "Reduce transparency" (the browser test tool can't emulate it); the rule is in the compiled CSS.

## Found while investigating
The floating look had two causes: the card styling (corners, border, shadow) and a gap: a `bottom-0` sticky bar stops at the scroll area's padding (24 px), so content showed beneath it. The shared bar uses `-bottom-4 sm:-bottom-gutter`, like the side panel's footer.

## Walk-through (both layouts)
Compared with the 053 runs: v1 252/252 pages load (200), v2 252/252; console errors 70 vs 70 on each (unchanged, all known). One difference per layout: the event dashboard's final address gains or loses `?product=bendie` (the product switch's own redirect, which varies between runs; not touched by 063). No new failures.
