# Tasks: Retire the old layout (071)

**Input**: [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/single-layout.md](./contracts/single-layout.md), [quickstart.md](./quickstart.md)

**Tests**: no new test suites. The spec verifies through the project checks and browser walk-throughs (SC-001 to SC-005). Existing tests are updated or removed where they only cover the old layout or the switch.

Format: `- [ ] T### [P] [US#] description (path)`. [P] means the task can run in parallel (different files, no dependency).

**Steps** (developer decision): step 1 is Phases 2–6 (one layout, switch and toggle removed, text), checked in the browser. Step 2 is Phase 7 (delete the v1 code). Then docs and polish.

## Phase 1: Setup

- [X] T001 Recreate the scratch worktree from `071-retire-old-layout` (never build in the main folder), install packages and copy `.env.test.local`. Record the baseline: tsc passes, the `npx vitest run` count, and `next build` passes with `/portal/*` shown as dynamic (quickstart §1)
- [X] T002 Before changing anything, run the walk-through tool in the **new** layout (`?shell=v2` / cookie) as a platform admin on the TEST server :3450. Save page-by-page results to `specs/071-retire-old-layout/evidence/before-v2/`, as the reference for "no behaviour change". Only the platform admin is recorded here, because before 071 the other roles couldn't see the new layout (analyze A1) (docs/bendie-revamp/tools/walkthrough.py)

## Phase 2: Foundational: one layout everywhere (blocks every story)

- [X] T003 Stop reading the `studio_shell` cookie in the portal layout, pass no layout down, and add `export const dynamic = 'force-dynamic'` so `/portal/*` keeps rendering per request (research R1) (src/app/portal/layout.tsx)
- [X] T004 Reduce `ShellContext` to the nav drawer state plus a constant `shell: 'v2'` (temporary, removed in T026). Remove `switchShell`, `ShellQueryOverride`, the cookie write and read, and the `useStudio2Access` import (research R2, contract) (src/components/shell/ShellContext.tsx)
- [X] T005 Make `PortalShell` always render the `AppShell` branch. Remove the v1 branch (`OrgSideNav`, `TopHeader`, `Studio2Invite`), `Studio2AccessProvider`, `Studio2Guard`, `ShellQueryOverride` and the `initialShell` prop. Keep every other provider and the toaster (src/components/shell/PortalShell.tsx)

**Checkpoint**: everyone gets the new layout. Callers that read `shell` see `'v2'`.

## Phase 3: User Story 1: everyone works in the one layout (P1)

**Goal**: any person, organisation, saved choice or page address gets the new layout, with no layout option anywhere.
**Independent Test**: as an org admin of an organisation with the switch off, holding a `studio_shell=v1` cookie, every page shows the new layout and the account menu has no layout item.

- [X] T006 [US1] Remove `ShellToggle` from the account menu in `HeaderParts`, then delete `src/components/shell/ShellToggle.tsx` (src/components/header/HeaderParts.tsx)
- [X] T007 [US1] Delete `src/lib/shellLayout.ts` and `shellLayout.test.ts`, `src/lib/studio2Access.tsx`, and `src/lib/studio2Rules.ts` and `studio2Rules.test.ts`. Inline the `'v2'` literal type where `Shell` was imported, and confirm nothing imports them (`tsc`) (src/lib/)
- [X] T008 [P] [US1] Drop the `studio_layout` Sentry tag:
  - `SentryTags` sets `studio_org` and `studio_page` only;
  - `studioTags()` loses the layout argument and `layoutFromCookie()` is removed;
  - update `sentryScrub.test.ts`;
  - remove the tag from the initial scope.

  (research R5) (src/components/shell/SentryTags.tsx, src/lib/sentryScrub.ts, src/lib/sentryScrub.test.ts, src/instrumentation-client.ts)

## Phase 4: User Story 2: no trace of a second layout or a pilot (P1)

**Goal**: no rendered text mentions "Studio 2.0", "current layout", "new layout", "switch back" or the pilot. The product is called Bendie Studio.
**Independent Test**: the quickstart §2 text search, and the step 1 walk-through screens.

- [X] T009 [P] [US2] Remove the "This page is part of Studio 2.0. In the current layout…" fallback from the Everyone, Team & access, Run of show and Modules & visibility pages. Each renders its Studio 2.0 page directly (src/app/portal/events/[eventId]/{everyone,team-access,run-of-show,modules}/page.tsx)
- [X] T010 [P] [US2] Tour text (research R4, R6), keeping the id `studio2` and the storage prefix:
  - title "Welcome to Bendie Studio", replay label "Take the tour";
  - first step "Welcome to Bendie Studio" with body "A one-minute look around…";
  - remove the "Switch back any time" step;
  - platform tour: "The Copilot at a glance", and "The Copilot adds the assistant to this organisation's event pages. Changes apply straight away."

  (src/lib/tours/tours.ts)
- [X] T011 [P] [US2] Copilot card text: "…ask the Copilot in their event pages" (src/components/copilot/CopilotOrgCard.tsx)

## Phase 5: User Story 3: platform admins have nothing layout-related to manage (P2)

**Goal**: no Studio 2.0 column, card or Settings row. The Copilot switch is unchanged.
**Independent Test**: as a platform admin, check the Organisations list and an organisation page; turn the Copilot switch on and off, then back.

- [X] T012 [P] [US3] Organisations list:
  - remove the `organization_studio2` read, `pilotOn` and the Studio 2.0 column;
  - move `data-tour="org-switch-columns"` to the Copilot column header;
  - intro text "…and whether the Copilot is on. Open one to change it."

  (src/app/portal/admin/organisations/page.tsx)
- [X] T013 [P] [US3] Organisation admin page: the switches row holds `CopilotOrgCard` only, with `data-tour="org-switches"` kept (src/app/portal/admin/organisations/[organizationId]/page.tsx)
- [X] T014 [P] [US3] Organisation Settings:
  - heading "Copilot" for admins and in the read-only view;
  - remove `Studio2PilotCard` and the `organization_studio2` read;
  - the read-only view lists the Copilot only;
  - error and loading states unchanged.

  (src/components/settings/OrgFeaturesSettings.tsx)
- [X] T015 [US3] Delete `src/components/shell/Studio2Pilot.tsx` (Guard, Invite, PilotCard). Depends on T005, T013 and T014. Confirm `src/` has no remaining reference to `organization_studio2`, `Studio2` or `studio2Access` outside comments

## Phase 6: Step 1 checkpoint (browser-checked before deleting anything)

- [X] T016 In the worktree: tsc, the full vitest suite, ESLint on the changed files, and `next build` with `/portal/*` dynamic (quickstart §1)
- [X] T017 Text search for SC-002 strings in `src/`: only comments may remain (quickstart §2)
- [X] T038 Before T018, check TEST read-only for the walk-through accounts: an organisation admin of an organisation whose Studio 2.0 switch is off, a plain **member**, a platform admin, and a person or organisation with no product (for `/portal/no-product`). If one is missing, stop and ask the developer; don't create accounts or rows without approval (analyze U1)
- [X] T018 Walk-through on TEST :3450 as an org admin (an organisation with the switch off), a member and a platform admin, each with a `studio_shell=v1` cookie and one `?shell=v1` page. Check every item in quickstart §3, plus `/portal/no-product` and `/portal/no-access` inside the new frame (analyze C1), and that the Copilot switch is toggled back to its original state. Save to `specs/071-retire-old-layout/evidence/step1/` and compare with `before-v2/` (SC-001, SC-002)

## Phase 7: User Story 4: the old layout is gone from the product (P2)

**Goal**: delete everything that only served the old layout, with no change in behaviour.
**Independent Test**: checks pass, no page chooses between layouts, and the walk-through matches step 1 page for page.

- [X] T019 [US4] Event layout renders `EventWorkspaceV2` only. Delete `src/components/shell/EventWorkspaceV1.tsx` and `src/components/portal/ManageModulesModal.tsx`, whose only caller is V1 (src/app/portal/events/[eventId]/layout.tsx)
- [X] T020 [P] [US4] Thin event pages render their Studio 2.0 component directly: agenda, basics, dashboard, emergency, event-photos, expo, facilitators, faqs, files, gallery, hero, info-center, news, terminology and theme (theme passes `focus="colours"`) (src/app/portal/events/[eventId]/*/page.tsx)
- [X] T021 [P] [US4] Delete the 15 old page versions:
  - `agenda/AgendaPageV1`;
  - `content/{Emergency,Expo,Faqs,InfoCenter,News}PageV1`;
  - `media/{EventPhotos,Files,Gallery}PageV1`;
  - `overview/DashboardV1`;
  - `setup/{Basics,Hero,Terminology,Theme}PageV1`;
  - `speakers/SpeakersPageV1`.

  Depends on T020 (src/components/)
- [X] T022 [P] [US4] Pages with an early return render the Studio 2.0 body only (research R8):
  - `everyone`, `team-access`, `run-of-show`, `modules`;
  - org `activity-log`, `assets`, `teams`;
  - `bendie` and `planner` (`OrgHomeV2` with the product; keep the loading, error, paused and unavailable guards);
  - the `/portal` root (Home when there's a product, otherwise the redirect to `/portal/no-product`).

  (src/app/portal/{page,bendie/page,planner/page,teams/page,assets/page,activity-log/page}.tsx, src/app/portal/events/[eventId]/{everyone,team-access,run-of-show,modules}/page.tsx)
- [X] T023 [P] [US4] Pages with inline branches keep their Studio 2.0 side only (research R8):
  - org People;
  - event Attendees (members) and Attendee travel (export);
  - Planner People (Team & access link and table);
  - Tasks, Checklist and Vendors (tables);
  - Logistics (flight and hotel tables, transport board);
  - Planner overview ("Open Team & access" link).

  Remove now-unused v1 state, handlers and imports in each (src/app/portal/people/page.tsx, src/app/portal/events/[eventId]/{members,attendee-travel,planner-people,planner-tasks,planner-checklist,planner-vendors,planner-logistics,planner-overview}/page.tsx)
- [X] T024 [P] [US4] Shared components keep their Studio 2.0 behaviour:
  - `CsvImportModal`: document reading where the Copilot is on;
  - `EventsOverviewPanel` and `NextMilestoneCard`: readiness;
  - `CreateEventModal`: Modules & visibility wording, Guided build on, brief kept.

  (src/components/portal/{CsvImportModal,EventsOverviewPanel,NextMilestoneCard,CreateEventModal}.tsx)
- [X] T025 [P] [US4] Confirm no other reader of `useShell().shell` remains (`grep "useShell" src`). `AppShell` uses only the nav fields, which stay (analyze I2) (src/components/shell/)
- [X] T026 [US4] Remove the constant `shell` from `ShellContext`, so it holds the nav drawer state only (contract). Depends on T019–T025 (src/components/shell/ShellContext.tsx)
- [X] T027 [US4] Delete `src/components/portal/TopHeader.tsx` and `src/components/portal/OrgSideNav.tsx`. Update the comments in `HeaderParts`, `useHeaderModel` and `orgNav.ts` that call them "the current header/sidebar"
- [X] T028 [US4] Unused-code sweep (research R3):
  - for every component, hook and helper the removed code imported, check it still has an importer;
  - delete those that don't (for example `OrganizationHome` and v1-only `EventWorkspaceParts` exports) and their tests;
  - keep `useHeaderModel`, `HeaderParts`, `orgNav`, `useEventWorkspace` and the domain modules.

  Record what was deleted in verification.md (src/)
- [X] T029 [US4] Confirm SC-003: `grep -rn "shell ===\|useShell().shell\|PageV1\|EventWorkspaceV1" src` returns nothing outside comments

## Phase 8: Step 2 checkpoint

- [X] T030 In the worktree: tsc, the full vitest suite (the count drops only by removed v1/switch tests), ESLint on the changed files, and `next build` with `/portal/*` dynamic (SC-005)
- [X] T031 Repeat T018's walk-through, including `/portal/no-product` and `/portal/no-access`. Save to `evidence/step2/` and compare page for page with `step1/`: same layout, same content, no new page errors (SC-004)

## Phase 9: Docs and polish

- [X] T032 [P] Runbook changes (research R7, FR-009):
  - remove migration 1 and renumber the rest 1–5, each marked "(was N)";
  - rewrite §0 (ratings compared with the baselines), §1 (everyone sees Bendie Studio after deploy), §4 (smoke test: single layout, Copilot card Off), §5 (the Copilot only) and Rollback (redeploy the previous `main`; the Copilot switch).

  (specs/062-rollout/runbook.md)
- [X] T033 [P] Session guide: single-layout sessions. Remove the A/B swap, time each task once in Bendie Studio, compare with `docs/bendie-revamp/baselines/`, ask the two ratings once, and remove the "not in the pilot" check (research R7) (specs/049-pilot/session-guide.md)
- [X] T034 [P] Tools: `seed_demo_org.py` stops writing `organization_studio2` (FR-011), and `walkthrough.py` drops the `studio_shell` cookie. `baseline.py` is left as it is, because it recorded v1 history (docs/bendie-revamp/tools/)
- [X] T035 [P] `context/architecture.md`: one layout, no Studio 2.0 switch, no `studio_layout` tag, and `/portal` forced dynamic. `context/progress-tracker.md`: a 071 entry (FR-010)
- [X] T036 Run `/imprint` to retire the v1-only patterns (TopHeader, OrgSideNav, the tab bar and the `…PageV1` pages) in `context/ui-registry.md`, pointing to their Studio 2.0 equivalents (FR-010)
- [X] T037 Write `specs/071-retire-old-layout/verification.md`: the checks after each step, the walk-through comparison (before-v2 → step 1 → step 2), the text search, what was deleted (with line counts), anything left as it is (the TEST table, `baseline.py`, design-history comments), and that organisations with the Copilot on but the Studio 2.0 switch off now see the Copilot (analyze N1)

## Dependencies

- T001 → T002 → foundation T003, T004, T005 → US1–US3.
- **US1 (T006–T008):** T007 after T004. T008 can run alongside.
- **US2 (T009–T011)** are independent of each other.
- **US3 (T012–T015):** T015 after T005, T013 and T014.
- **Step 1 checkpoint (T016, T017, T038, T018)** comes before any of Phase 7.
- **US4 (T019–T029):** T021 after T020. T026 after T019–T025. T027 and T028 after T026. T029 last.
- **T030–T031** after Phase 7. **Docs (T032–T037)** can start after T018, and T037 comes last.

## Parallel examples

- **Phase 4:** T009, T010 and T011 touch different files.
- **Phase 5:** T012, T013 and T014, then T015.
- **Phase 7:** T020/T021, T022, T023, T024 and T025 touch disjoint files, then T026 → T027 → T028 → T029.
- **Phase 9:** T032–T035 together.

## Implementation strategy

There's no separate MVP: step 1 (Phases 2–6) is the shippable product change, and step 2 is a behaviour-neutral clean-up checked against it. Stop at the step 1 checkpoint and look at the walk-through before deleting anything.

## Phase 10: Convergence

- [X] T039 Remove the old-workspace-only state from `useEventWorkspace()` (Manage modules open state, the group step and tab-scroll state with its scroll/resize effect, `scrollGroups`, `currentGroup*`, `groupSteps`, `groupHref`, `isSteppedGroup` and any other returned field nothing outside the hook reads), keeping availability, redirects and the journey unchanged (src/lib/useEventWorkspace.ts) per FR-008, SC-003 (partial)
- [X] T040 Move the types still imported from `PlannerPeopleList.tsx` and `PlannerGroundTransportList.tsx` to a types-only module, update their importers, and delete the unused old list components (src/components/portal/, src/components/planner/, src/lib/planner/participants.ts) per FR-008 (partial)
- [X] T041 Make the Studio 2.0 activity wording the only behaviour: drop the `studio2` flag from `describeEntry` and `areaLabel`, and update `ActivityPageV2` and `activityPresentation.test.ts` (src/lib/activityPresentation.ts) per FR-008 (partial)
