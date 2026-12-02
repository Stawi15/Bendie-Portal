# Verification: 042 People — Team & access

Test environment only; no data was changed. The editor and the invite dialog were opened and closed without saving.

## Static (2026-12-02)
- tsc clean; lint clean on the changed files; vitest 238 (+3 `teamAccess.test.ts`, +1 navigation).
- `next build` passes (worktree).
- **Authorization:** the new list route's steps 1–6 were diffed against the per-person route. They are identical apart from the memberId check and the log labels.

## Browser and route (`evidence/checks.json`): 19/19
| Area | Checks |
|---|---|
| Route | 200 with every team member and a state; **each state equals the per-person editor's read** (SC-002); Bendie-only event → 403 `product_unavailable`; event staff who isn't on the event → 404 (workspace admission, step 3); org admin → 200 (same rule as today's editor) |
| Page | sidebar entry last in People and current; header shows Bendie Planner; table with access badges; a row opens today's Planner access editor and the list reloads on close; Add team member opens today's invite flow |
| Everyone | Planner access column and panel section (with a Team & access link) for admins; none on a Bendie-only event |
| Others | phone 390 px, no sideways scrolling; no page errors (admin, staff, org admin); the current layout keeps the panel on Planner Overview |

**Not exercised in the browser:** the page's "You can't change Planner access" state (403 `permission_admin_denied`). The test environment has no account that is an event member but not an administrator on the Planner event. The route returns it from the same `canAdministerPlannerPermissions` check as the per-person route.

## Walk-through (production build, parallel, ~5 min), against 041
- **v1:** 252/252, 0 differences.
- **v2:** 252/252, 1 difference (Summit › Agenda for org admin, captured mid-load in 041's run).
