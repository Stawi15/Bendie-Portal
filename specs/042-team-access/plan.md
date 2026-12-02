# Plan: People — Team & access

| Part | Files |
|---|---|
| Server read | `src/lib/plannerPermissions.ts`: `readPermissionStates(plannerEventId, members)`, one `.in('profile_id', …)` query, shaped with the existing `shapeState` / `defaultFlagsForPortalRole`. Route `src/app/api/events/[eventId]/planner-permissions/route.ts` (GET; steps 1–6 copied inline from the per-person route; team via service role). |
| Client | `src/lib/people/teamAccess.ts`: response types, `accessSummary(state)` (Off / On · preset / Not set up yet), module counts, filter. Tests. |
| Page | `src/components/people/TeamAccessPageV2.tsx`: `DataTable`, search, "Include attendees", row → `PlannerPermissionsModal` (refresh on close); add / import as the panel does. Route `src/app/portal/events/[eventId]/team-access/page.tsx` (v2; v1 note). |
| Navigation | `V2_EXTRA_SECTIONS` + `showWith: 'planner-people'`, so the entry appears only when Participants is available. |
| Everyone | Planner access column and panel section when the list route returns 200. |

Constitution v2.0.0: ✅ brownfield · ✅ one new read-only route, same authorization as its sibling, no new permission · ✅ no DB change · ✅ writes through existing routes · ✅ tokens/patterns.
