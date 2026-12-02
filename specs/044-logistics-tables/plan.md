# Plan: Logistics tables

| Part | Files |
|---|---|
| 044a domain | `src/lib/planner/participants.ts`: `participantTravelGaps`, `matchesParticipant` (+ tests) |
| 044a table | `src/components/planner/PlannerPeopleTableV2.tsx` (same props as `PlannerPeopleList` + `selectedId`) |
| 044a page | `planner-people/page.tsx`: v2 → table, v1 → today's list (one switch; loading and saving untouched) |
| 044b / 044c | Same approach for Vendors, Checklist and Tasks, with their inline controls as table cells |

**Decision:** keep inline controls inline (Feature 019 batched status, stage ticks, notes); moving them into the panel would change approved behaviour.

Constitution v2.0.0: ✅ brownfield (v1 list untouched, page logic untouched) · ✅ pure tested helpers · ✅ no DB/API.
