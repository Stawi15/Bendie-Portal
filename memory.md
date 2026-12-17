# Memory: 072 Library, Activity and Teams access (built, verified on TEST, reviewed, converged; merged into redesign)

Last updated: 2026-12-17

## What was built

- Branch `072-library-activity-access` from `redesign` 4d66f1e (after 071). Spec Kit docs in `specs/072-library-activity-access/` (spec with Clarifications + FR-001–FR-015, plan, research, data-model, contracts/access-rules.md, quickstart, tasks T001–T042 all [X], `verification.md`, `evidence/`).
- **Migration** `supabase/migrations/zz_org_library_activity_access.sql` (rerunnable; post-check 10/0/2; rollback section at the end):
  - helpers `is_organization_staff(org)` (owner/admin/member — Teams reads) and `can_use_org_library(org)` (org admin owner/admin, or host/organizer/admin of a non-binned event of the org);
  - Library (`organization_assets` + `org-assets` files): list/upload for Library users, delete for org admins; `org_assets_public_read` removed (bucket still public, links work);
  - Activity (`organization_audit_log`): read org admins; direct insert platform admins only; open insert removed;
  - Teams/team members: read by staff only (attendees out).
  - **Applied to TEST** (`baqivpboykobrqlxxoph`) by the developer, latest version, twice. **Not on production.**
- **App** (display only; RLS enforces): `useOrgAdmin` and `useLibraryAccess` (calls the `can_use_org_library` RPC; check error → show page) in `src/lib/useWorkspaceRole.ts`; header model exposes `showActivity` / `showLibrary`, read by `OrgSidebar`, `CommandPalette`, `HeaderParts` (bell); `/portal/activity-log` shows "Only organisation admins can see this" for non-admins (no read); `LibraryPageV2` drops "managed by Stawi", Delete for org admins only, lock note + short subtitle for non-users; `ActivityPageV2` drops 050's "kept by Stawi" state; `useRecentActivity` gets an `enabled` flag; `isOrgAdminRole` in `workspaceContext.ts` (+ test).
- **Docs:** runbook (`specs/062-rollout/runbook.md`) migration 6 with pre-check → apply → post-check → deploy, smoke test, rollback; `context/schema-reference.md` changelog + §11 + old "Flagging" note resolved; `context/architecture.md`; `context/ui-registry.md` (Library/Activity update + new "Access note" pattern); `MIGRATION_ORDER.md`.

## Decisions made

- Org admin = owner/admin; organisation staff = owner/admin/member (Teams reads only); event organiser = host/organizer/admin.
- **Library = org admins + organisers of non-binned events + platform admins.** Plain members are NOT Library users (production: 287 of 307 `member` rows only attend events). Library hidden in sidebar/⌘K for non-users, like Activity.
- Activity: org admins only; hidden everywhere for others. Teams writes unchanged.
- Production: run the read-only pre-check first (must match the 23-row "Before" set), then migration 6, then deploy 072 code. Code without the migration shows org admins an empty Library/Activity.

## Problems solved

- Studio admits only users with an organisation membership (Feature 003 middleware): an event organiser with no membership gets "No organisation yet". The DB rule still covers them; Studio pickers need any membership (even attendee).
- Image pickers take the organisation from the event (`currentEvent.organization_id`), not the org context.
- Uploading inside `AssetPickerModal` selects the new image and closes the picker (by design).
- Names for SQL role checks are in `profiles.full_name`, not auth metadata. Middleware caches membership — restart :3450 after membership changes.

## Current state

- All checks pass on TEST: SQL role checks (rls-checks.md incl. rerun), browser checks (browser/, browser-organiser/, browser-narrowed/, us5/), platform-admin walk-through (no regressions vs 071), tsc/ESLint clean, vitest 509/509, build ok. TEST data clean (0 assets, files, teams; test organiser has no membership; test organiser account "Studio Test Organiser" exists, event role organizer on Studio Test Summit 2027).
- Committed on the 072 branch, merged into `redesign`, pushed.

## Next session starts with

- Pilot sessions / rollout preparation; when production goes ahead, runbook §2 migrations 1–6 (6 = this one, pre-check first). Earlier candidates: the slow Planner Participants page; a redesign→main PR plus a rollout dry run.

## Open questions

- Review issue 3 (minor, open): `useOrgAdmin` caches a failed role lookup as "not admin" for the session, so the Activity page and Library Delete could be hidden for a real org admin until reload (Library page itself uses `useLibraryAccess`, which fails open).
