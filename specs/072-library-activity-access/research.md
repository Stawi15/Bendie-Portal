# Research: Library, Activity and Teams access (072)

All facts below were read from the TEST database (`baqivpboykobrqlxxoph`) and the code on 2026-12-17. Production was not read, so FR-013's pre-check confirms it matches.

## Current state (verified on TEST)

| Area | Rule today | Problem |
|---|---|---|
| `organization_assets` | SELECT / INSERT / DELETE: `portal_is_global_admin()` only. No UPDATE policy. | Nobody but platform admins can list, upload or delete. |
| `storage.objects`, bucket `org-assets` (public) | `org_assets_public_read` SELECT `bucket_id = 'org-assets'` (anyone); INSERT/UPDATE/DELETE `portal_is_global_admin()` | Uploads fail for everyone else; anyone (even signed out) can **list** every organisation's file names. |
| `organization_audit_log` | SELECT `portal_is_global_admin()`; INSERT `"System can insert organization audit log entries"` WITH CHECK `true` | Org admins can't read; **anyone signed in can insert fake history** for any organisation. |
| `teams`, `team_members` | SELECT `is_organization_member(...)`; writes org admins + platform admins (Feature 016) | `is_organization_member` includes role `attendee` (30 of 32 org members on TEST). |

Other facts:

- **Automatic logging is SECURITY DEFINER.** It runs as the owner, so RLS doesn't apply to its insert.
  - `log_org_content_change()` (triggers on `organization_assets`, `teams`, `team_members`) is SECURITY DEFINER.
  - So is `log_organization_product_change()` (triggers on `organization_products`, `organization_planner_links`).
- **The only direct insert is platform-admin only.** It is `logProductHistory()` (`src/lib/orgProductsAdminServer.ts`), which inserts with the signed-in user's client. Its only caller is `app/api/admin/organizations/[organizationId]/events/[eventId]/products/route.ts`, behind `requirePlatformAdmin`.
- **Helpers:**
  - `is_organization_admin(org_id, uid)`: role owner/admin.
  - `is_organization_member(org_id, uid)`: any role, including attendee.
  - `is_event_manager(ev_id, uid)`: event role host/organizer/admin.
  - `try_uuid(text)`.
  - All are SECURITY DEFINER and executable by everyone.
- **`event_members.organization_id` matches `events.organization_id`** for all 38 rows on TEST. We still join `events`, the source of truth.
- **File paths are `{organizationId}/{uuid}-{name}`** (`src/lib/assetUpload.ts`). Upload uses `upsert: false`, and delete calls `storage.remove()`, which needs SELECT and DELETE on the object.
- **Storage rules key on the first path segment.** The established form is `try_uuid(split_part(name, '/', 1))`, as in `storage_event_files_*` and `storage_event_photos_*`.
- **App:**
  - `LibraryPageV2` shows non-platform-admins "The Library is managed by Stawi for now" (Feature 050, written for the old rules). It hides Upload and the list for them.
  - `AssetPickerModal` has no gate; it just fails.
  - The Activity page, the sidebar item, ⌘K `org:activity` and the header bell (`useRecentActivity`) are shown to everyone.
- **Who reads Teams:** project docs describe Teams as portal-only (grouping people for event assignment). Nothing here suggests the attendee app reads them.
- **Constitution III:** a migration replacing earlier objects must sort after them, so it gets a `zz_` prefix. `src/types/database.ts` has no Functions section, so the new helpers need no type change.

## Decisions

### R1: Two new helpers, caller-only

- **Decision:**
  - `is_organization_staff(org_id uuid)`: the caller has org role owner, admin or member.
  - `can_use_org_library(org_id uuid)`: `is_organization_admin(org_id, auth.uid())` (owner/admin — **narrowed 2026-12-17 after `/review`**: plain members are not Library users, because in production 287 of 307 `member` rows only attend events; `is_organization_staff` stays for Teams), or the caller is host, organizer or admin on any event whose `events.organization_id = org_id` **and that isn't in the bin** (`events.deleted_at is null`). The helper is SECURITY DEFINER, so the bin's restrictive "not in bin" rules don't apply inside it; the `deleted_at` filter is needed explicitly (developer decision, 2026-12-17 analyze U1).
  - Both are SQL, STABLE, SECURITY DEFINER, `search_path = public`, and use `auth.uid()` only.
- **Rationale:** one place for each rule (constitution II). They have no `uid` parameter, so nobody can use them to probe other people's roles; the existing helpers allow that, and we don't copy it.
- **Alternatives considered:**
  - Reusing `is_organization_member`: rejected, because it includes attendees.
  - Inlining the EXISTS in every policy: rejected, because it duplicates logic 7 times.
  - Using `event_members.organization_id`: rejected; join `events` instead.

### R2: Add new rules; keep existing platform-admin rules

- **Decision:** add new permissive policies next to the existing `Global admins can …` and `org_assets_admin_*` ones, which stay untouched (FR-011). Exactly three existing policies are replaced:
  - `"System can insert organization audit log entries"`: the open insert.
  - `org_assets_public_read`: the open file listing.
  - `teams_select_org_member` and `team_members_select_org_member`: attendee reads. These are two policies that make up one change.
- **Rationale:** minimal change. Platform-admin behaviour is provably unchanged.

### R3: Library list (`organization_assets`)

| Action | Rule |
|---|---|
| SELECT | `can_use_org_library(organization_id)` |
| INSERT | `can_use_org_library(organization_id)` AND `uploaded_by = auth.uid()` AND `storage_path LIKE organization_id::text \|\| '/%'` |
| DELETE | `is_organization_admin(organization_id, auth.uid())` |

The INSERT checks stop someone recording an upload under another person's name or pointing a record at another organisation's file. The app already sends `uploaded_by = user.id` and that path.

### R4: Image files (`storage.objects`, bucket `org-assets`)

Let `org := try_uuid(split_part(name, '/', 1))`.

| Action | Rule |
|---|---|
| SELECT (replaces `org_assets_public_read`) | `bucket_id = 'org-assets' AND (portal_is_global_admin() OR can_use_org_library(org))` |
| INSERT | `bucket_id = 'org-assets' AND can_use_org_library(org)` |
| DELETE | `bucket_id = 'org-assets' AND is_organization_admin(org, auth.uid())` |

- **Image links keep working.** The bucket is public, so `/storage/v1/object/public/org-assets/…` links don't use RLS, and the attendee app is unaffected (FR-004).
- **What tightens:** only listing file names through the storage API.
- **Why SELECT has to allow these people:** `storage.remove()` needs SELECT, so org admins can delete.
- **No UPDATE rule:** the app never updates these files.

### R5: Activity (`organization_audit_log`)

- SELECT: `is_organization_admin(organization_id, auth.uid())`, added next to the platform-admin read.
- INSERT: drop `"System can insert organization audit log entries"`. Add `org_audit_log_insert_platform_admin` WITH CHECK `portal_is_global_admin()`, which `logProductHistory` needs.
- The triggers are SECURITY DEFINER, so automatic entries keep working (FR-006).

### R6: Teams

Replace `teams_select_org_member` with `teams_select_org_staff` (`is_organization_staff(organization_id)`). Replace `team_members_select_org_member` with `team_members_select_org_staff` (same join through `teams`, using `is_organization_staff`). Writes stay unchanged (FR-010).

### R7: Rerunnable migration

- **File:** `supabase/migrations/zz_org_library_activity_access.sql`.
- **Helpers:** `create or replace function`.
- **Policies:** every new policy is preceded by `drop policy if exists <new name>`, and every replaced policy by `drop policy if exists <old name>`. Running it twice gives the same result (SC-007).
- **Wrapped in one transaction**, with a header comment explaining why it exists.
- **Rollback:** a commented-out section at the end restores the four replaced policies with their exact old text and drops the new ones.

### R8: Production pre-check (FR-013)

A read-only query lists `pg_policies` for the three tables plus `storage.objects` rows that mention `org-assets`. The developer compares the output with the expected "before" list in `contracts/access-rules.md`. If anything differs, stop and decide before applying. The query goes in the runbook next to migration 6.

### R9: App: who sees what

- **New hook `useOrgAdmin(organizationId)`** in `src/lib/useWorkspaceRole.ts`.
  - It returns `{ isOrgAdmin, loading }`: platform admin means true straight away; otherwise the org role is owner or admin.
  - It reuses that file's session `orgRoleCache` and `getUserOrgRole`, so there are no extra requests.
  - It is for display only; the database rules enforce access.
- **Where it's used:**
  - Header model (`useHeaderModel`): calls `useOrgAdmin` once and exposes `showActivity` (false while loading). `useRecentActivity` gets an `enabled` flag, so it doesn't read for non-admins. The header bell and its list, the `OrgSidebar` Activity item and ⌘K's `org:activity` all read `m.showActivity`, so there is one decision point (analyze D1).
  - `/portal/activity-log`: while the role is loading, a skeleton. If not an admin, `DataTable.Empty` with the title "Only organisation admins can see this" and a one-line explanation. Otherwise the page as today. The log hook runs only inside the admin branch, so non-admins make no read.
  - `LibraryPageV2`:
    - remove the Feature 050 "managed by Stawi" note, so the list and Upload are shown to everyone who opens it;
    - show Delete only when `isOrgAdmin`;
    - update the intro text if it mentions Stawi.
- **Rationale:** reuses the existing role cache and the `DataTable` empty-state pattern.
- **Alternatives considered:** a server route to compute access, rejected as unneeded, since RLS already enforces it.

### R10: Docs

- Runbook §2: migration 6 with its check and the pre-check. Rollback: how to undo migration 6.
- `supabase/migrations/MIGRATION_ORDER.md`: the new file.
- `context/schema-reference.md`: a changelog entry, replacing the old "Flagging, not changed — confirm with your team" note's conclusion.
- `context/architecture.md`: the access table for `org-assets`.
- `context/ui-registry.md`: the Library note change.
