# Implementation Plan: Library, Activity and Teams access

**Branch**: `072-library-activity-access` | **Date**: 2026-12-17 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/072-library-activity-access/spec.md`

## Summary

Widen the organisation Library to staff and event organisers, restrict deleting to org admins, open Activity to org admins only (closing the open insert), and limit Teams reads to staff. The change has two parts:
- **The database:** one rerunnable migration (`zz_org_library_activity_access.sql`) with 2 caller-only helper functions and 10 policies. It replaces 4 existing policies and keeps every platform-admin rule.
- **The app:** small display changes. A new `useOrgAdmin` hook hides Activity entry points and the Library's Delete for non-admins, the Activity page gets an admin-only empty state, and the Library's old "managed by Stawi" note is removed.

Decisions and the facts behind them are in [research.md](research.md) (R1–R10). The exact rules are in [contracts/access-rules.md](contracts/access-rules.md).

## Technical Context

**Language/Version**: TypeScript 5 (Next.js 15 App Router, React 19); PostgreSQL (Supabase) SQL

**Primary Dependencies**: Supabase JS client (browser), Supabase Postgres RLS and Storage

**Storage**: Supabase Postgres tables `organization_assets`, `organization_audit_log`, `teams`, `team_members`; Storage bucket `org-assets` (public)

**Testing**: vitest (unit, for the hook's pure logic); role checks against TEST inside rolled-back transactions; Playwright browser checks on a production build (:3450); the existing walk-through

**Target Platform**: Web (Bendie Studio portal); the attendee mobile app reads image links only

**Project Type**: Web application (brownfield)

**Performance Goals**: no new requests for platform admins; one cached org-role read per organisation per session for everyone else (reusing `useWorkspaceRole`'s cache)

**Constraints**:
- TEST first, and the developer applies migrations.
- Never write to production; production gets the change after a read-only pre-check.
- Platform-admin behaviour must not change.
- The migration must be rerunnable.

**Scale/Scope**: 1 migration; about 8 app files (`ActivityPageV2.tsx`, `useWorkspaceRole.ts`, `OrgSidebar.tsx`, `CommandPalette.tsx`, `useHeaderModel.ts`/`HeaderParts.tsx`, `useRecentActivity.ts`, `activity-log/page.tsx`, `LibraryPageV2.tsx`); 5 docs

## Constitution Check

*Gate before Phase 0; re-checked after Phase 1.*

| Principle | Check | Status |
|---|---|---|
| I. Brownfield preservation | Existing platform-admin rules and org-admin Teams writes kept; only 4 rules replaced, each to fix a stated gap. No unrelated refactor. The Library page keeps its layout. | Pass |
| II. Architecture boundaries | Access decided in one place: the two helpers, used by every policy. The client hook is display-only and reuses `getUserOrgRole` and the existing role cache. No service-role use; no new API route. | Pass |
| II. Two authorization tiers | Library writes and Activity reads are scoped to one organisation, resolved from the row's own `organization_id` (or the file path) in RLS, never from a client-selected organisation. Org privilege grants no admin roles. | Pass |
| III. Database safety | Change goes through a migration in `supabase/migrations/`; it gets a `zz_` prefix because it replaces earlier policies. It has a header comment, is rerunnable, and includes a rollback. RLS was checked against the live TEST policy set; production is confirmed by a pre-check. No column change, so `database.ts` is untouched (it has no Functions section). | Pass |
| IV. Security | Closes an open insert (fake history) and an anonymous file listing. Helpers take no user ID (no role probing). No secrets. | Pass |

Re-check after design: unchanged, Pass.

## Project Structure

### Documentation (this feature)

```text
specs/072-library-activity-access/
├── spec.md
├── plan.md               # this file
├── research.md           # R1–R10
├── data-model.md         # entities, helpers, access matrix
├── quickstart.md         # validation steps
├── contracts/
│   └── access-rules.md   # before/after policy set, pre-check, post-check, app contract
├── checklists/requirements.md
└── tasks.md              # /speckit-tasks
```

### Source Code (repository root)

```text
supabase/migrations/
├── zz_org_library_activity_access.sql   # NEW: helpers + 10 policies, replaces 4, rollback section
└── MIGRATION_ORDER.md                    # add entry

src/lib/useWorkspaceRole.ts               # add useOrgAdmin(organizationId) sharing orgRoleCache; useLibraryAccess (asks can_use_org_library; 2026-12-17)
src/lib/useRecentActivity.ts              # add `enabled` flag (no read when false)
src/components/shell/OrgSidebar.tsx       # Activity item only for org admins; Library item only for Library users (m.showLibrary)
src/components/shell/CommandPalette.tsx   # filter org:activity for non-admins and org:library for non-Library users
src/components/header/useHeaderModel.ts   # isOrgAdmin → recent activity enabled / shown (showActivity); useLibraryAccess → showLibrary
src/components/header/HeaderParts.tsx     # bell + list only when shown
src/app/portal/activity-log/page.tsx      # loading / admin-only note / page
src/components/org/LibraryPageV2.tsx      # drop "managed by Stawi"; Delete only for org admins; note + no Upload for non-Library users (2026-12-17)
src/components/org/ActivityPageV2.tsx     # drop 050's "kept by Stawi" state (found in the T015 check)

specs/062-rollout/runbook.md              # migration 6, pre-check, rollback
context/schema-reference.md               # changelog entry
context/architecture.md                   # org-assets access
context/ui-registry.md                    # Library / Activity notes
```

**Change 2026-12-17 (after `/review`)**: Library users narrowed to org admins (owner/admin), event organisers of non-binned events, and platform admins: `can_use_org_library` uses `is_organization_admin` instead of `is_organization_staff`. Teams reads keep `is_organization_staff`. See spec Clarifications.

**Structure Decision**: Brownfield Next.js app. The migration sits with the existing ones. App changes reuse the shell components and the role cache that already exist.

## Implementation order

1. **Migration file and checks.** Write `zz_org_library_activity_access.sql` and run the pre-check on TEST (quickstart §1). The developer applies it twice, then the post-check runs.
2. **Role checks.** Run them as each role (quickstart §3) and save the evidence.
3. **App changes** (R9), with a unit test for the hook's role-to-admin logic.
4. **Code checks and browser checks** (quickstart §4–5).
5. **Docs** (R10).
6. **`/review`, then `/speckit-converge`.**

**Deploy order** (runbook): the migration on production first, then the code. Either order is safe:
- the old code with the new rules just makes pickers work and keeps the old Library note;
- the new code with the old rules shows non-admins an empty Library whose uploads fail, as pickers do today. That's why the migration goes first.

## Complexity Tracking

No constitution violations to justify.
