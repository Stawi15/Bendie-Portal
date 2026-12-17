# Tasks: Library, Activity and Teams access

**Input**: Design documents from `specs/072-library-activity-access/` ([spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/access-rules.md](contracts/access-rules.md), [quickstart.md](quickstart.md))

**Tests**:
- One unit test for the new hook's role logic. It is the only new pure logic.
- Access is verified by role checks on TEST (quickstart §3) and browser checks (quickstart §4), with evidence in `evidence/`.

**Rules for every task**:
- TEST only (`baqivpboykobrqlxxoph`). Never write to production.
- The developer applies migrations.
- Builds and browser checks run in the scratch worktree, not the main folder.
- Redact user IDs and emails in evidence.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Create `specs/072-library-activity-access/evidence/`. Run the pre-check query from contracts/access-rules.md on TEST (read-only) and save the output to `evidence/before-policies.md`. Confirm it matches the contract's "Before" table; stop and report if not.
- [X] T002 Find the TEST user IDs for each role in quickstart §3 (platform admin, Bendie Demo Org admin, org staff with role member, event organiser who isn't an org member, org attendee, a user from another organisation) with read-only queries. Record them redacted in `evidence/rls-checks.md`. If a role has no TEST account, report it and ask the developer before creating one.

---

## Phase 2: Foundational (blocks every story)

**Purpose**: the access rules and the shared admin hook.

- [X] T003 Write `supabase/migrations/zz_org_library_activity_access.sql`. It needs:
  - a header comment (why it exists; 072; replaces 4 policies; TEST first, then runbook migration 6), all in one transaction;
  - `create or replace function public.is_organization_staff(org_id uuid)` and `public.can_use_org_library(org_id uuid)` (SQL, STABLE, SECURITY DEFINER, `set search_path = public`, `auth.uid()` only, event join through `events.organization_id`, ignoring events in the bin with `events.deleted_at is null`) per research R1;
  - `drop policy if exists` for the 4 replaced and the 10 new policy names, then `create policy` for the 10, exactly as in contracts/access-rules.md "After" (R2–R6);
  - the post-check queries as comments;
  - a commented-out rollback that recreates the 4 old policies with their "Before" text and drops the 10 new ones and the 2 functions.
- [X] T004 Add the new file to `supabase/migrations/MIGRATION_ORDER.md`: the 072 entry, after the existing `zz_` files, with its dependency on `000_authorization_helper_functions_baseline.sql`.
- [X] T005 **Developer step:** ask the developer to apply `zz_org_library_activity_access.sql` to TEST, then apply it a second time. After each run, run the post-check (expect 10, 0, 2) and save both outputs to `evidence/after-policies.md` (SC-007).
- [X] T006 [P] Add `useOrgAdmin(organizationId)` to `src/lib/useWorkspaceRole.ts`:
  - it returns `{ isOrgAdmin, loading }` and reuses `orgRoleCache` and `getUserOrgRole`;
  - a platform admin means `{ true, false }` straight away;
  - no organisation means `{ false, false }`;
  - it is display-only, with a comment saying the database rules enforce access.
  
  Extract the role-to-admin rule into a pure exported function `isOrgAdminRole(role)` (owner/admin → true).
- [X] T007 [P] Add a unit test for `isOrgAdminRole`: owner and admin are true; member, attendee and null are false. Put it in `src/lib/useWorkspaceRole.test.ts`, or the existing `src/lib/workspaceContext.test.ts` if that's where role logic is tested.

**Checkpoint**: the rules are live on TEST and the hook exists.

---

## Phase 3: User Story 1: organisers can use the Library and image pickers (P1) 🎯 MVP

**Goal**: staff and event organisers see, pick and upload Library images (FR-001, FR-002, FR-004).

**Independent Test**: as staff and as an event organiser, open the Library and an event image picker; see the images; upload one.

- [X] T008 [US1] In `src/components/org/LibraryPageV2.tsx`, remove the Feature 050 `managedByStawi` branch: the "The Library is managed by Stawi for now" empty state and the Upload hiding. Everyone who opens the page gets the loading, error, empty and list states and Upload, and the rules decide what loads. Update the comment to say 072 opened the Library to staff and event organisers.
- [X] T009 [US1] Run the Library role checks from quickstart §3 inside rolled-back transactions, and append the results to `evidence/rls-checks.md`:
  - **listing:** `organization_assets` and the `org-assets` files, per role;
  - **adding records:** inserts with your own `uploaded_by` and the right path; inserts with someone else's `uploaded_by` or another organisation's path are refused;
  - **files:** uploads into your own organisation's folder work, and into another organisation's folder are refused;
  - **attendees and signed-out users** can list 0 files;
  - **binned events:** inside the same rolled-back transaction, set the organiser's only Demo Org event's `deleted_at`, and their Library access is gone (0 rows, upload refused).
- [X] T010 [US1] Browser check on a :3450 production build, TEST:
  - as the org admin, as staff and as an event organiser, the Library lists the images and Upload works (each uploads one image, so T015 shows the org admin's own upload; SC-001);
  - as the org admin, picking that image on one event page works; as an event organiser, the image picker lists, uploads and selects on all 6 pages (Activities, Excursions, Expo, News, Event photos, App appearance; SC-001, SC-002).
  
  Save screenshots to `evidence/us1/`. Delete the test images afterwards as the org admin (T013).

**Checkpoint**: US1 works on its own; the pilot is unblocked.

---

## Phase 4: User Story 2: only org admins delete Library images (P1)

**Goal**: FR-003, FR-009.

**Independent Test**: an org admin deletes an image; staff and organisers see no Delete, and a direct delete is refused.

- [X] T011 [US2] In `src/components/org/LibraryPageV2.tsx`, show each image's Delete action only when `useOrgAdmin(organizationId).isOrgAdmin` (hidden while loading). Copy link stays for everyone.
- [X] T012 [US2] Role checks:
  - a delete from `organization_assets` returns 1 row for the org admin and 0 for staff and organisers;
  - a `storage.objects` delete in `org-assets` works for the org admin and is refused otherwise.
  
  Append to `evidence/rls-checks.md`.
- [X] T013 [US2] Browser check:
  - the org admin sees Delete, deletes the test images from T010, and each image and its file go;
  - staff and organisers see no Delete.
  
  Save to `evidence/us2/`.

---

## Phase 5: User Story 3: org admins see their organisation's Activity (P2)

**Goal**: FR-005, FR-006 (automatic logging).

**Independent Test**: an org admin uploads an image and sees the entry in Activity with their name.

- [X] T014 [US3] Role checks:
  - `organization_audit_log` reads return rows for the platform admin and the org admin, and 0 for staff, organisers and attendees;
  - another organisation's admin sees none of Demo Org's rows;
  - an org admin's `organization_assets` insert creates an audit entry with them as the actor (automatic logging still works).
  
  Append to `evidence/rls-checks.md`.
- [X] T015 (also removed ActivityPageV2's Feature 050 "kept by Stawi" screen, which hid the list from org admins; see evidence/browser/README.md) [US3] Browser check as the org admin: Activity is in the sidebar, ⌘K and the header bell. The page lists Demo Org's history, including the org admin's own T010 upload and the T013 deletes, each with the person's name (SC-004). Save to `evidence/us3/`.

---

## Phase 6: User Story 4: Activity hidden from everyone else and can't be faked (P2)

**Goal**: FR-006 (no direct inserts), FR-007, FR-008.

**Independent Test**: staff see no Activity anywhere and get the admin-only note on direct visit; a direct insert is refused.

- [X] T016 [P] [US4] In `src/components/shell/OrgSidebar.tsx`, render the Activity item only when `m.showActivity` (the shell header model from T018, already read there via `useShellHeaderModel`). It is false while the role loads. Do not call `useOrgAdmin` here: one decision point.
- [X] T017 [P] [US4] In `src/components/shell/CommandPalette.tsx`, filter `org:activity` out of `ORG_DESTINATIONS` unless `m.showActivity` (the header model it already reads, from T018). Do not call `useOrgAdmin` here.
- [X] T018 [US4] Add an `enabled` option to `useRecentActivity(organizationId, orgLoading, enabled)` in `src/lib/useRecentActivity.ts`. When false: no read, empty entries, unread 0. In `src/components/header/useHeaderModel.ts`, call `useOrgAdmin(organizationId)` once, pass `enabled = isOrgAdmin` and expose `showActivity = isOrgAdmin` (false while loading). This is the single source for the sidebar, ⌘K and the header (do T018 before T016 and T017). In `src/components/header/HeaderParts.tsx`, render the recent-activity bell, its list and "View all activity" only when `m.showActivity`.
- [X] T019 [US4] In `src/app/portal/activity-log/page.tsx`, gate with `useOrgAdmin`:
  - **loading:** the page skeleton;
  - **not an admin:** a heading of "Activity" plus `DataTable.Empty`, with the title "Only organisation admins can see this" and a short line: "Each event's own changes are on its Activity page.";
  - **admin:** the existing `ActivityPageV2`.
  
  Move `useOrgActivityLog()` into an inner component rendered only for admins, so non-admins make no read.
- [X] T020 [US4] Role checks:
  - an insert into `organization_audit_log` is refused for the org admin, staff, organisers and attendees, and allowed for the platform admin (rolled back);
  - a platform-admin product switch still logs.
  
  Append to `evidence/rls-checks.md`.
- [X] T021 [US4] Browser check as staff and as an event organiser:
  - no Activity in the sidebar, ⌘K or the header (SC-005);
  - `/portal/activity-log` shows "Only organisation admins can see this", with no audit-log request in the network log.
  
  Save to `evidence/us4/`.

---

## Phase 7: User Story 5: attendees can't read Teams or the Library list (P3)

**Goal**: FR-004, FR-010.

**Independent Test**: as an attendee, team, team-member and Library reads return nothing; staff still see Teams; org admins still edit them.

- [X] T022 [US5] Role checks:
  - `teams` and `team_members` reads return 0 for the org attendee and for another organisation, and rows for staff and the org admin;
  - an org admin's team update works (rolled back);
  - `organization_assets` reads return 0 for the attendee.
  
  Append to `evidence/rls-checks.md`.
- [X] T023 [US5] Browser check: as staff, People › Teams lists the teams; as the org admin, editing a team still works (undo the edit). Save to `evidence/us5/`.

---

## Phase 8: Polish and cross-cutting

- [X] T024 Code checks in the scratch worktree: `npx tsc --noEmit`, `npx vitest run`, ESLint on the changed files, and `next build` (54 `/portal` routes ƒ). Save the build log to `evidence/build.log`.
- [X] T025 Platform admin walk-through (`docs/bendie-revamp/tools/walkthrough.py`, `WALKTHROUGH_ROLES=stawi_admin`) against :3450. Compare with `specs/071-retire-old-layout/evidence/converge/`: there should be no new differences or console errors (SC-006, FR-011). Save to `evidence/walkthrough/`.
- [X] T026 [P] In `specs/062-rollout/runbook.md`:
  - §2: add migration 6 (`zz_org_library_activity_access.sql`), with the post-check from the contract, the production pre-check ("run first; stop if it differs"), and "apply before the 072 code";
  - §4 smoke test: an org admin uploads to the Library;
  - Rollback: undo with the file's rollback section.
- [X] T027 [P] In `context/schema-reference.md`:
  - add a 2026-12-17 changelog entry for 072 (helpers, the policy set, 4 replaced);
  - update the old "Flagging, not changed — confirm with your team" note to say it was resolved by 072;
  - update §11's table notes.
- [X] T028 [P] In `context/architecture.md`, update the `org-assets` row and the access notes: who can list, upload and delete, and that Activity is org admins only. In `context/ui-registry.md`, update the Library entry (no "managed by Stawi" note; Delete for org admins only) and the Activity entry (the admin-only empty state).
- [X] T029 Write `specs/072-library-activity-access/verification.md`: what was checked, results by requirement and success criterion, and links to the evidence.
- [X] T030 Run `/review`, then `/speckit-converge`.

---

## Dependencies

- **Phase 1 → Phase 2.** T005 depends on T003 and needs the developer to apply the migration.
- **US1** needs T005. **US2, US3 and US4** need T005 and T006. **US5** needs T005 only.
- **Within US4:** T018 comes first (it adds `showActivity` to the header model), then T016 and T017.
- **The test images:** T010 creates them, T013 deletes them, and T015 checks that both appear in Activity. So run in order T010 → T013 → T015.
- **Phase 8** comes after all stories. T026–T028 can run in parallel with the checks.

## Parallel examples

- T006 and T007 can run while waiting for the developer's T005.
- T016 and T017 touch different files, and both run after T018 (they read `m.showActivity`).
- T026, T027 and T028 are separate docs.

## Implementation strategy

1. **MVP (Phases 1–3):** the migration plus removing the Library note. This alone unblocks images for clients.
2. Then add US2 (Delete for admins only) and US4 (hide Activity), which are display safety on top of rules that are already live.
3. US3 and US5 are mostly verification of the migration.
4. One commit at the end, after `/review` and converge. Commit, merge or push only when asked.

## Phase 9: Convergence

- [X] T031 Add `src/components/org/ActivityPageV2.tsx` (removal of the Feature 050 "kept by Stawi" state) to the touched-files list and Scale/Scope count in `specs/072-library-activity-access/plan.md` per plan: touch-points / FR-005 (partial)

## Phase 10: Narrow the Library to org admins and event organisers (developer decision 2026-12-17, FR-015)

- [X] T032 In `supabase/migrations/zz_org_library_activity_access.sql`, make `can_use_org_library` use `is_organization_admin(org_id, auth.uid())` instead of `is_organization_staff(org_id)`; keep `is_organization_staff` for Teams
- [X] T033 [P] Add `useLibraryAccess(organizationId)` to `src/lib/useWorkspaceRole.ts` (asks `can_use_org_library`; platform admin true; check error → show page); in `src/components/org/LibraryPageV2.tsx` hide Upload and show "Only organisation admins and event organisers can use the Library" when false
- [X] T034 [P] Update spec (Clarifications, FR-001, FR-015, edge case), plan, research R1, data-model matrix, contract, quickstart
- [X] T035 Developer re-applies the migration to TEST (twice); post-check still 10/0/2, and `can_use_org_library` no longer references `is_organization_staff`
- [X] T036 SQL role checks again: member without organiser role → Library list 0, record and file upload refused, Teams still readable; org admin and organiser unchanged. Update `evidence/rls-checks.md`
- [X] T037 Browser check on a rebuilt :3450: staff tester (member, no organiser role) sees the note and no Upload; org admin and organiser unchanged. Save to `evidence/browser-narrowed/`
- [X] T038 [P] Update `context/schema-reference.md`, `context/architecture.md`, `context/ui-registry.md`, the runbook migration 6 row and `verification.md` (FR-001, FR-015, SC-001)

## Phase 11: Review follow-up on the narrowing (developer decision 2026-12-17)

- [X] T039 Hide Library in the sidebar and ⌘K for people who can't use it: `showLibrary` (from `useLibraryAccess`) in `src/components/header/useHeaderModel.ts`, read by `src/components/shell/OrgSidebar.tsx` and `src/components/shell/CommandPalette.tsx` (FR-015)
- [X] T040 [P] Shorten the Library subtitle for non-users in `src/components/org/LibraryPageV2.tsx`; describe both helpers and the narrowing in the header of `supabase/migrations/zz_org_library_activity_access.sql` (comment only, no SQL change)
- [X] T041 Rebuild :3450; browser check: staff tester has no Library in the sidebar or ⌘K and sees the short subtitle on a direct visit; org admin unchanged. Save to `evidence/browser-narrowed/`; update `verification.md` (FR-015)

## Phase 12: Convergence

- [X] T042 In `specs/072-library-activity-access/plan.md`, extend the touched-file notes for `useHeaderModel.ts`, `OrgSidebar.tsx` and `CommandPalette.tsx` to include `showLibrary` (Library hidden for non-users) per plan: touch-points / FR-015 (partial)
