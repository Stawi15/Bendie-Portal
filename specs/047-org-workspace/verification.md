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

# Verification: 047b People and Teams as tabs

Test environment only. One test team ("ZZ047b team") was created and deleted through the UI. Afterwards the test database had no ZZ047 teams (checked).

## Static (2026-12-03)
- tsc and lint clean; vitest 260/260; `next build` passes (worktree).
- **Teams logic lifted verbatim:** `useTeamsAdmin` matches the original lines of `teams/page.tsx` exactly (diff: one blank line).

## Browser (`evidence/checks-047b.json`): 13/13
1. People shows the People | Teams tabs, with People current.
2. People's actions are unchanged (Add Person, Import spreadsheet).
3. The sidebar has no separate Teams link.
4. The Teams tab opens `/portal/teams`, and People stays active in the sidebar.
5. The breadcrumb reads People › Teams.
6. Creating a team shows it in the table with 0 members.
7. Manage members opens today's modal.
8. Search narrows the table.
9. Delete (with confirmation) removes the team, and it stays gone after a reload.
10. No page errors.
11. Phone width: no sideways scrolling on Teams.
12. **Event staff see Teams read-only:** the note shows, with no Create or Delete.
13. **Current layout:** Teams cards and Create Team are unchanged, with no tabs.

Test-script notes:
- The members modal closes with its Done button (not Escape).
- The first version of check 9 could pass with a team left over from an earlier run. It now reloads the page and checks again.

## Walk-through (~5.5 min per layout), against 047a: 2 differences per layout, neither on a 047b page
- **Org admin › Tester › Participants:** it loaded this time (it timed out in 047a's walk-through). This is the known Planner slowness.
- **Event staff `/portal` "TypeError: Failed to fetch" (both layouts):**
  - intermittent: it came back once in 6 direct loads, then not at all in 8 loads that listened only on the Home;
  - most likely a request cut off when the test leaves the sign-in page;
  - 047b doesn't touch this page. Logged.

## 047b review fixes
1. **The People tab uses the Studio 2.0 header, matching Teams:** the same heading size, `btn-secondary` / `btn-primary` and the shared search field. The current layout's header is kept line for line.
2. **The tab bar and FilterTabs share their segment classes** (`SEGMENT_TRACK`, `segmentClass` in `src/components/data/FilterTabs.tsx`).
3. **Search fields on both tabs keep the standard 18 rem width.** They had stretched across the page; found from the screenshot.

Rerun: 15/15 (two new checks: People uses the shared search field, and the People and Teams headings match). People search filters, and there's no sideways scrolling at phone width (`evidence/people.png`). The test database has no ZZ047 teams afterwards.

# Verification: 047c Library and Activity

Test environment only. One test image (`zz047c-test.png`) was uploaded and deleted through the app. Afterwards the test database had no organisation assets and no `org-assets` storage files (checked).

## Static (2026-12-03)
- tsc clean; vitest 260/260; `next build` passes (worktree).
- Lint: two warnings that moved with the code (the `<img>` in the current Assets page; the `fetchAssets` effect dependency).
- **The lifts are verbatim:** `useOrgAssets` and `useOrgActivityLog` match the pages' original lines. The only additions are `loadFailed` (state plus one line setting it). `formatSize` was moved unchanged.

## Browser (`evidence/checks-047c.json`): 23/23
- **Library (platform admin):**
  - heading, with Library active in the sidebar;
  - empty state;
  - upload shows the image in the grid;
  - Copy link copies the image's URL;
  - opening an image shows it in a new tab;
  - search, including "No images match";
  - delete with confirmation;
  - a failed read (faked 500) shows an error, and Retry recovers.
- **Activity:**
  - entries, including the upload and delete just made;
  - a row expands (`aria-expanded`);
  - the Action filter shows only removals, and Reset clears it;
  - a failed read shows an error, and Retry recovers;
  - technical details are platform-admin only.
- No page errors; no sideways scrolling at phone width on either page; the current layout's Assets and Activity Log pages are unchanged.

## Found during checks: existing access rules (not changed; for the developer)
On the test database, `organization_assets` and the `org-assets` storage bucket let only **platform admins** see, add or delete images. `organization_audit_log` is readable only by platform admins. So for an **org admin**, in both layouts:
- the Library is always empty;
- Upload fails (storage 400);
- Activity says "No activity yet", even after they change teams.

These rules aren't in the repo's migrations, so their intent is unclear.

## Walk-through (~6 min per layout), against 047b
- **v2:** only the intended change. `/portal/assets` → "Library" and `/portal/activity-log` → "Activity" for each role.
- **v1:** one difference, the intermittent "TypeError: Failed to fetch" on `/portal` (org admin this time), on a page 047c doesn't touch. It has now appeared in two runs in a row (event staff in 047b) and needs a closer look.

## 047c review fixes
1. **Studio 2.0 says "Library" everywhere:** Activity rows ("added an image to the Library"), the Area filter, and the Library's delete prompt. The prompt now names App appearance, News, Expo and Event photos instead of "Hero & Branding". The current layout's wording is unchanged (unit tests pin it).
2. **One shared row description:** both Activity pages build a row's text with `describeEntry` in `src/lib/activityPresentation.ts` (3 new unit tests; vitest 263/263).
4. **The intermittent "TypeError: Failed to fetch" on `/portal` came from the test, not the app.**
   - After sign-in, the page the app lands on checks the user with Supabase (`GET auth/v1/user`). The walk-through's `login()` returned as soon as the address contained `/portal`, and the next `goto` cancelled that check.
   - Supabase's auth library logs a cancelled request itself (`console.error`). The walk-through clears its error list at the start of each visit, so the error was counted against the next page (`/portal`).
   - Measured: 18 of 36 sign-ins reproduced it, and in all 18 the cancelled `auth/v1/user` was the cause, logged on the page being left.
   - `login()` now waits for the landing page to settle: 0 of 36.
   - In the app itself, moving between pages doesn't cancel requests this way.

Rerun: 25/25 (two new checks: the Library wording in Activity and the Area filter, and the delete prompt's names). The test database has no assets or storage files left.

Walk-through rerun (fixed tool): **no "Failed to fetch" in either layout** (0 of 252 visits each). The other differences:
- the greeting's time of day;
- one page captured mid-load in the current layout (Tester › Files for the org admin, which 047c doesn't touch).

Still open for the developer (finding 3): Library and Activity are platform-admin only in the database.
