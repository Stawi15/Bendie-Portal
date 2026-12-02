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

## Review fixes (2026-12-02, approved "fix 1-3 then merge")
| # | Finding | Fix |
|---|---|---|
| 1 | One `.in()` with every id could overflow the request URL on large events | `readPermissionStates` reads in batches of 100 ids |
| 2 | Everyone asked for Planner access even for people who can't see it | A display gate with today's rule first (Stawi admin, or org owner/admin); the route still re-checks everything |
| 3 | Planner Overview duplicated the team list in Studio 2.0 | In Studio 2.0 it shows "Open Team & access"; the current layout keeps the panel |
| 4 | No "Show more" paging | Not changed (not asked) |

Re-checked: tsc, lint, vitest 238, build in a worktree; browser and route **21/21** (new F2: the org admin still gets the column; F3: Studio 2.0 Planner Overview shows the link and no duplicate list). The batching path above 100 ids isn't exercised by the test data (2 people); it's the same query per batch.
