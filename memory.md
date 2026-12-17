# Memory: 071 Retire the old layout (built, verified, reviewed, converged; merged into redesign)

Last updated: 2026-12-17

## What was built

- Branch `071-retire-old-layout`, made from `redesign` at fa48e3f (after 070). Spec Kit docs are in `specs/071-retire-old-layout/`. T001–T041 are all [X], including the Phase 10 convergence tasks T039–T041. Results are in `verification.md` (§1–10) and `evidence/` (`baseline.md`, `before-v2/`, `step1/`, `step2/`, `converge/`). No migration.
- **One layout for everyone (Bendie Studio):**
  - `PortalShell` always renders `AppShell`.
  - `ShellContext` holds only the small-screen nav drawer state.
  - `app/portal/layout.tsx` is `force-dynamic`.
- **Removed:**
  - the `studio_shell` cookie, `?shell=` and the account-menu layout toggle (`ShellToggle`, `shellLayout`);
  - the per-org Studio 2.0 switch and its UI (`studio2Access`, `studio2Rules`, `Studio2Pilot`, the Organisations column and the org-page and Settings rows);
  - all v1 code: `EventWorkspaceV1`, `ManageModulesModal`, 14 `…PageV1` files plus `DashboardV1`, `TopHeader`, `OrgSideNav`, `OrganizationHome` and its cards, `SaveStatus`, the Planner v1 lists, `PlannerTeamAccessPanel`, `PlannerPeopleList` and `PlannerGroundTransportList`.
  - The full list is in `evidence/step2/deleted.md`.
- **Text:**
  - tour "Welcome to Bendie Studio" / "Take the tour", with the Switch back step removed;
  - Copilot card and Settings heading read "Copilot";
  - Sentry tags: `studio_org` and `studio_page` (the `studio_layout` tag is dropped).
- **Convergence clean-up:**
  - `useEventWorkspace()` returns only the 20 fields the workspace reads;
  - participant and transport types now live in `src/lib/planner/participants.ts` and `transport.ts`;
  - `activityPresentation` has no `studio2` flag.
- **Docs and tools:**
  - runbook `specs/062-rollout/runbook.md`: migration 1 (`studio2_organization_pilot`) is taken off production, leaving 5 migrations;
  - pilot session guide rewritten;
  - context docs updated (architecture, ui-rules, ui-tokens, ui-registry, tracker) and the bendie-design skill;
  - `seed_demo_org.py` turns on the Copilot only;
  - the walkthrough tools have no layout option.

## Decisions made

- Developer decisions in /architect: drop the Studio 2.0 switch entirely; remove everything in one feature built in two steps (1: single layout + switch removal + text; 2: delete unreachable v1 code); the product is called "Bendie Studio".
- Where the two layouts differed, keep the v2 behaviour (R8).
- The tour keeps id `studio2` and the storage prefix `bendie.tours.v1:` (R4), so people who have seen it aren't shown it again.
- The `organization_studio2` TEST table and its migration file stay; only the production runbook drops it.
- "Studio 2.0" stays in code comments, specs and `context/` as design history.
- `/review`: the developer chose to leave the repeated "Copilot" heading in Settings for platform admins and the half-empty switches row.

## Problems solved

- The keepv2 script left `//` comments as JSX text, which had to be turned into `{/* */}` comments.
- The tour never auto-starts in automated browsers (`navigator.webdriver`). Checks start it from Settings, "Take the tour".
- `organization_studio2` has no `updated_at` column.
- Walk-through differences between runs are usually pages caught mid-load. Recheck after load before treating one as a regression.

## Current state

- 071 is complete. Final checks:
  - tsc passes; vitest 502/502; ESLint is clean;
  - `next build` passes with 54 `/portal` routes;
  - walk-through: 252 visits, all 200; matches step 2 apart from one mid-load page, rechecked fine;
  - a second converge found no gaps.
- TEST's Studio Test Org has the Copilot on (studio2 row on, now unused).

## Next session starts with

- Run the pilot sessions (`specs/049-pilot/session-guide.md`).
- Then plan the production rollout per `specs/062-rollout/runbook.md` (5 migrations; the user applies migrations).

## Open questions

- Possible follow-ups, not started:
  - redesign the pages never converted (Activities, Excursions, Networking, Games, Notifications, event Activity log, Planner link & sync, Planner agenda/Production/overview, Attendees, Attendee travel, Settings, Bin, Events lists, platform admin);
  - eventually drop the unused TEST `organization_studio2` table.
