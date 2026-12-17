# Verification — 071 Retire the old layout (one Bendie Studio)

Branch `071-retire-old-layout` (from `redesign` fa48e3f). No migration. Checks ran in the scratch worktree with `.env.test.local`, against TEST only (`baqivpboykobrqlxxoph`), on a production build served on :3450. Evidence: [`evidence/`](evidence/).

**Status:** steps 1 and 2 pass. Every signed-in person in every organisation gets Bendie Studio. With the old `studio_shell=v1` cookie, `?shell=v1` and an organisation whose Studio 2.0 switch is off, every page showed the one layout. After the v1 code was deleted, the walk-through matched step 1 page for page. `/review` and `/speckit-converge` are still to run.

## 1. Automated checks

| Check | Baseline (fa48e3f) | Step 1 | Step 2 |
|---|---|---|---|
| `tsc --noEmit` | pass | pass | pass |
| vitest | 509/509, 56 files | 502/502, 54 files | 502/502, 54 files |
| ESLint, changed files | — | clean | 0 errors (3 warnings that were already there: exhaustive-deps in attendee-travel and members) |
| `next build` | pass, 54 `/portal` routes ƒ | pass, 54 ƒ | pass, 54 ƒ |

The 7 fewer tests are exactly the tests of the two deleted helper modules: `shellLayout.test.ts` (5) and `studio2Rules.test.ts` (2). None of the deleted components had tests.

`/portal/*` stays dynamic through `export const dynamic = 'force-dynamic'` in `app/portal/layout.tsx` (R1); it used to be dynamic because the layout read the cookie.

First-load JS, step 1 → step 2: `/portal` 324 → 322 kB, `/portal/bendie` 331 → 323 kB, event dashboard 289 → 284 kB, event agenda 358 → 354 kB, `/portal/people` 329 → 329 kB.

## 2. Walk-throughs (before → step 1 → step 2)

Tool: `docs/bendie-revamp/tools/walkthrough.py` (80 visits per role: organisation, platform and every event-sidebar page for two events), plus extra checks for the items it doesn't cover.

| Run | Who | Setup | Result |
|---|---|---|---|
| Before (T002) | platform admin | Studio 2.0 via cookie | 80 visits, all 200; one existing console error (a 403 on the summit Members page) |
| Step 1 (T018) | platform admin, org admin, member | old `studio_shell=v1` cookie; Studio Test Org's Studio 2.0 switch **off** (developer-approved, turned back on afterwards) | 240 visits, all 200. Platform admin vs before: 79 of 80 identical; the 80th (tester Hero) was captured mid-load and matches when reloaded. Org admin and member vs the last full v2 run (053-v2): 0 pages differ |
| Step 2 (T031) | the same three | old cookie; switch left on (the app no longer reads it) | 240 visits, all 200. vs step 1: 238 of 240 identical; the 2 differences are load timing (step 1 recorded the loading heading "Event") |

No run added a console error. The member's 403 and 406 errors on pages they can't read (People, the tester event) appear in every earlier walk-through.

**Extra checks** (each role, steps 1 and 2; `evidence/step*/extra-checks.json`, `tour-check.json`):
- `/portal`, Settings, `/portal/no-product`, `/portal/no-access`, an event page with `?shell=v1`, and People with `?shell=v1`: all 200, inside the one frame (`[data-shell="v2"]`).
- Account menu: no layout option.
- Home: no pilot invitation.
- Settings: a "Copilot" section only.
- Tour, started from Settings (by design it never starts on its own in an automated browser): "Welcome to Bendie Studio", 6 steps, no "Switch back" step. The platform tour has 5 steps; its Organisations step reads "…and whether the Copilot is on."
- Platform admin: the Organisations list has no Studio 2.0 column, and the tour marker is on the Copilot column. The organisation page has the Copilot card only. The Copilot switch turned on → off → on and was still on after a reload.

TEST state after the runs: Studio Test Org has the Copilot on and its `organization_studio2` row on, as before 071.

## 3. Text search (SC-002)

`grep -rniE "Studio 2\.0|current layout|new layout|switch back|ready for you" src`, outside comments and tests: no user-facing text. In the browser, the same strings were searched on every extra-check page, the account menu and every tour step, and none were found.

Also changed: the ⌘K search words "pilot" and "studio 2.0" were removed from the Organisations entry; the platform tour step became "Turn it on or off" (one switch left).

## 4. Nothing chooses between layouts (SC-003)

`grep -rn "shell ===\|useShell().shell\|PageV1\|EventWorkspaceV1\|DashboardV1\|studio_shell" src`, outside comments: nothing. `ShellContext` holds the nav drawer state only. Compared with HEAD, no file in `src/components`, `src/lib` or `src/contexts` was left without an importer.

## 5. What was deleted

38 files, 6,989 lines (full list with line counts in [`evidence/step2/deleted.md`](evidence/step2/deleted.md)). Across the branch the source diff is about 345 lines added and 8,550 removed.

- **Step 1:** `ShellToggle`, `shellLayout` (+ test), `studio2Access`, `studio2Rules` (+ test), `Studio2Pilot` (guard, invitation, pilot card).
- **Step 2:**
  - `EventWorkspaceV1` and `ManageModulesModal`;
  - the 15 old page versions (14 `…PageV1` + `DashboardV1`);
  - `TopHeader`, `OrgSideNav`;
  - `OrganizationHome`, `NextMilestoneCard`, `MetricCard`, `NeedsAttentionCard`, `SaveStatus`, `useSaveStatus`;
  - the old Planner lists (`PlannerTaskList`, `PlannerChecklistList`, `PlannerVendorList`, `PlannerFlightList`, `PlannerHotelList`) and `PlannerTeamAccessPanel`.
- **Exports** left unused by 071 and removed: `HeaderContextControls`, `CONTACT_TYPES`, `EVENT_GROUP_DESCRIPTIONS`, `SETUP_BASICS_DESCRIPTION`.
- **Pages simplified** to their Studio 2.0 body: the 15 thin event pages, Everyone, Team & access, Run of show, Modules, the org Home routes, Teams, Library, Activity, People, Attendees, Attendee travel, and Planner people, tasks, checklist, vendors, logistics and overview. The shared components `CsvImportModal`, `EventsOverviewPanel` and `CreateEventModal` keep the Studio 2.0 behaviour (R8).

## 6. Behaviour notes

- **Copilot reach (analyze N1):** organisations with the Copilot on but the Studio 2.0 switch off now see the Copilot, because every page is the Studio 2.0 page. On TEST both test organisations had both switches on, so nothing changed there. On production neither switch has been turned on yet.
- `/portal` shows Home when the organisation has a product (no redirect to `/portal/bendie` or `/portal/planner`); with no product it goes to `/portal/no-product` as before.
- Old `studio_shell` cookies and `?shell=` links are simply ignored.

## 7. Left as it is

- The TEST `organization_studio2` table and `supabase/migrations/studio2_organization_pilot.sql` (history; nothing reads them). The production runbook no longer applies it (§2 now has 5 migrations, marked "(was N)").
- `docs/bendie-revamp/tools/baseline.py` (it recorded v1 history).
- "Studio 2.0" in code comments, specs and `context/` as design history. The tour keeps its id `studio2` and storage prefix, so people who saw it aren't shown it again (R4).
- Follow-up candidates, not done here (scope):
  - fields of `useEventWorkspace()` that only the old workspace used (group steps, tab scrolling, Manage modules state);
  - `PlannerPeopleList` and `PlannerGroundTransportList` now kept only for their exported types;
  - the `studio2` flag of `activityPresentation` (`describeEntry`, `areaLabel`), which every caller now passes as true.

## 8. Docs

- `specs/062-rollout/runbook.md`: one layout after deploy, migration 1 removed and the rest renumbered, smoke test and rollback updated.
- `specs/049-pilot/session-guide.md`: single-layout sessions compared with the v1 baselines.
- Tools: `seed_demo_org.py` turns on the Copilot only; `walkthrough.py` and `walkthrough_fast.py` have no layout option or cookie.
- `context/architecture.md`, `context/progress-tracker.md` (071 entry; 070 marked merged), and `context/ui-registry.md` (17 entries marked retired or updated, pointing to their Studio 2.0 equivalents).

## 9. Review fixes (2026-12-17)

`/review` found 8 issues (2 important, 6 minor). Fixed at the developer's request:
- **Stale docs (FR-010):** `context/ui-rules.md` described `OrgSideNav` and the old event tab bar and floating "Next", and pointed to `MetricCard`. It now describes the one layout (`AppShell`, `OrgSidebar`, `EventSidebar` + canvas), and stat numbers point to `OrgHomeV2`'s figures. `context/ui-tokens.md`'s card recipe no longer cites the deleted `basics/page.tsx` and `MetricCard.tsx`.
- **Skill:** `.claude/skills/bendie-design/SKILL.md` no longer lists the deleted `SaveStatus`; it names `DataTable`, `RightPanel` and `InspectorFooter` instead.
- **CSS:** the old sidebar's `.sidebar-panel` / `.sidebar-label` rules (unused since `OrgSideNav` was deleted) are removed from `src/globals.css`. Two shell comments no longer refer to v1.
- **Comment:** `PortalShell`'s comment on `ShellProvider` now says what it holds (the drawer state).

Checks after the fixes: tsc passes; `next build` passes with 54 `/portal` routes ƒ.

Left as they are (developer's choice): the repeated "Copilot" heading in Settings for platform admins, the half-empty switches row, and the follow-up candidates in §7.

## 10. Convergence tasks T039–T041 (2026-12-17)

`/speckit-converge` turned the §7 follow-up candidates into T039–T041 (FR-008, partial). Done:
- **T039:** `useEventWorkspace()` no longer holds the Manage modules state, the group steps, the tab-scroll refs, state and effects, `areaProductFor` or `groupHref`. It returns only the 20 fields the workspace reads. Availability, the Planner capability states, redirects and the journey are unchanged.
- **T040:** the participant and transport types moved to `src/lib/planner/participants.ts` and `src/lib/planner/transport.ts`; `PlannerPeopleList.tsx` and `PlannerGroundTransportList.tsx` are deleted.
- **T041:** `describeEntry` and `areaLabel` have no `studio2` flag; the Library wording is the only wording. `activityPresentation.test.ts` is updated.

Checks: tsc passes; vitest 502/502 (54 files); ESLint clean on the changed files; `next build` passes with 54 `/portal` routes ƒ ([`evidence/converge/build.log`](evidence/converge/build.log)).

Walk-through (`walkthrough.py`, 3 roles + 3 screen widths, 252 visits, all 200; [`evidence/converge/`](evidence/converge/)): 238/240 match step 2 on status, final URL, flags and console errors. The 2 differences are one page (platform admin, tester event's Attendee travel) caught while still loading; rechecked after load, it shows the same page as step 2 with no console errors ([`tester_attendee-travel-recheck.jpg`](evidence/converge/screenshots/stawi_admin/tester_attendee-travel-recheck.jpg)).

A second `/speckit-converge` found no remaining gaps.
