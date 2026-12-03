# Verification: 047a one Home

Test environment only; no data was changed.

## Static (2026-12-03)
- tsc clean; lint clean on the changed files; vitest 260 (+5 `home.test.ts`); `next build` passes (worktree).
- **Recent activity lifted verbatim:** every original line of OrganizationHome is present in it or in `useOrgActivity`; only the RecentActivityCard import line and a comment changed.

## Found and fixed during checks
A draft keeps the lifecycle "draft" whatever its dates, so the first version:
- never counted the (draft) Summit as coming up ("Upcoming 0", empty Coming up);
- kept the finished (draft) Tester event, 26–28 Nov, under Needs attention.

"Current" now also uses dates: an event that has ended isn't current, and a future draft is. Unit tests cover both.

## Browser (`evidence/checks-047a.json`): 10/10
1. `/portal` shows the one Home (no product redirect).
2. **Needs attention agrees with the readiness API** for the Summit.
3. Coming up lists the draft Summit; the finished Tester event is in neither list.
4. The product filter (Bendie Planner) hides the Bendie-only Summit.
5. A row opens the event's dashboard.
6. `/portal/planner` shows the Home with Planner preselected.
7. No page errors.
8. Phone width with no sideways scrolling.
9. Event staff: the Home loads.
10. **Current layout:** `/portal` still redirects to a product home.

Test-script note: with Playwright's synchronous API, `page.url` only updates during a Playwright call. A loop that just reads `page.url` and sleeps never sees a navigation, so H5 first "failed" with a correct page. It now uses `wait_for_url`; navigation from the Home is instant.

## Walk-through (~6 min), against 046
- **v2:** the intended changes are on `/portal`, `/portal/bendie` and `/portal/planner` for each role. The Home now shows "Good …, <name>" instead of redirecting, and the old product homes' `error_text` flag is gone. Otherwise one page was captured mid-load (Tester › Agenda).
- **v1:** no change apart from the item below.
- **Existing slowness, not from 047:** the org admin's Tester › Participants page has taken 10–15 s in every walk-through since 040 (9.5–15.2 s). Today it passed the 30 s walk-through limit in both layouts; a direct check took 13 s. 047 doesn't touch that page. Logged for investigation.
