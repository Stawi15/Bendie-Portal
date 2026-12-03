# Plan: Ground transport board

| Part | Files |
|---|---|
| Domain (pure) | `src/lib/planner/transport.ts`: `occupancyTone`, `canDropOn`, `matchesMovement`, `passengerMatches` (+ tests) |
| Board | `src/components/planner/TransportBoardV2.tsx`: same props as `PlannerGroundTransportList` + `onMoveTo`; HTML5 drag and drop; chips on two lines |
| Page | `planner-logistics/page.tsx`: `handleMoveTo` (same move endpoint as the Move form; toast; reload); v2 → board, v1 → today's list |

Constitution v2.0.0: ✅ brownfield (v1 list and every existing handler untouched) · ✅ no DB/API change (existing endpoint) · ✅ keyboard alternative · ✅ tokens.
