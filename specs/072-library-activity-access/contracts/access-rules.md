# Contract: access rules (072)

The migration `supabase/migrations/zz_org_library_activity_access.sql` must leave exactly this set. Names are fixed so the pre-check, the checks and the rollback can rely on them.

## Before (TEST, verified 2026-12-17; production expected to match)

| Table | Policy | Cmd | Rule |
|---|---|---|---|
| `organization_assets` | Global admins can view organization assets | SELECT | `portal_is_global_admin()` |
| `organization_assets` | Global admins can insert organization assets | INSERT | `portal_is_global_admin()` |
| `organization_assets` | Global admins can delete organization assets | DELETE | `portal_is_global_admin()` |
| `organization_audit_log` | Global admins can view organization audit log | SELECT | `portal_is_global_admin()` |
| `organization_audit_log` | System can insert organization audit log entries | INSERT | `true` |
| `storage.objects` | org_assets_public_read | SELECT | `bucket_id = 'org-assets'` |
| `storage.objects` | org_assets_admin_insert / _update / _delete | INSERT / UPDATE / DELETE | `bucket_id = 'org-assets' AND portal_is_global_admin()` |
| `teams` | teams_select_org_member | SELECT | `is_organization_member(organization_id, auth.uid())` |
| `team_members` | team_members_select_org_member | SELECT | `EXISTS (teams t … is_organization_member(t.organization_id, auth.uid()))` |
| `teams`, `team_members` | Global admins can … ; teams_*_org_admin ; team_members_*_org_admin | writes and SELECT | unchanged by 072 |

## After

**Removed** (4): `System can insert organization audit log entries`, `org_assets_public_read`, `teams_select_org_member`, `team_members_select_org_member`.

**Added** (10):

| Table | Policy | Cmd | Rule |
|---|---|---|---|
| `organization_assets` | org_assets_select_library_users | SELECT | `can_use_org_library(organization_id)` |
| `organization_assets` | org_assets_insert_library_users | INSERT | `can_use_org_library(organization_id) AND uploaded_by = auth.uid() AND storage_path LIKE organization_id::text \|\| '/%'` |
| `organization_assets` | org_assets_delete_org_admin | DELETE | `is_organization_admin(organization_id, auth.uid())` |
| `storage.objects` | org_assets_files_select | SELECT | `bucket_id = 'org-assets' AND (portal_is_global_admin() OR can_use_org_library(try_uuid(split_part(name, '/', 1))))` |
| `storage.objects` | org_assets_files_insert_library_users | INSERT | `bucket_id = 'org-assets' AND can_use_org_library(try_uuid(split_part(name, '/', 1)))` |
| `storage.objects` | org_assets_files_delete_org_admin | DELETE | `bucket_id = 'org-assets' AND is_organization_admin(try_uuid(split_part(name, '/', 1)), auth.uid())` |
| `organization_audit_log` | org_audit_log_select_org_admin | SELECT | `is_organization_admin(organization_id, auth.uid())` |
| `organization_audit_log` | org_audit_log_insert_platform_admin | INSERT | `portal_is_global_admin()` |
| `teams` | teams_select_org_staff | SELECT | `is_organization_staff(organization_id)` |
| `team_members` | team_members_select_org_staff | SELECT | `EXISTS (SELECT 1 FROM teams t WHERE t.id = team_members.team_id AND is_organization_staff(t.organization_id))` |

**Kept unchanged:** every `Global admins can …` policy on these four tables, `org_assets_admin_insert/_update/_delete`, and all `teams_*_org_admin` / `team_members_*_org_admin` write policies.

**Functions added** (2): `is_organization_staff(uuid)` (caller's org role is owner, admin or member) and `can_use_org_library(uuid)` (org admin — owner/admin, narrowed 2026-12-17 — or host/organizer/admin on an event of that organisation that isn't in the bin, `events.deleted_at is null`).

## Production pre-check (read-only, FR-013)

```sql
select tablename, policyname, cmd, coalesce(qual, with_check) as rule
from pg_policies
where (schemaname = 'public' and tablename in ('organization_assets','organization_audit_log','teams','team_members'))
   or (schemaname = 'storage' and tablename = 'objects'
       and coalesce(qual, '') || coalesce(with_check, '') ilike '%org-assets%')
order by tablename, cmd, policyname;
```

It must return exactly the "Before" rows above: 5 rows on `organization_assets` and `organization_audit_log`, 4 on `storage.objects`, and the existing `teams`/`team_members` set. If anything differs, stop.

## Post-check

```sql
select count(*) from pg_policies where policyname in (
  'org_assets_select_library_users','org_assets_insert_library_users','org_assets_delete_org_admin',
  'org_assets_files_select','org_assets_files_insert_library_users','org_assets_files_delete_org_admin',
  'org_audit_log_select_org_admin','org_audit_log_insert_platform_admin',
  'teams_select_org_staff','team_members_select_org_staff');                       -- → 10
select count(*) from pg_policies where policyname in (
  'System can insert organization audit log entries','org_assets_public_read',
  'teams_select_org_member','team_members_select_org_member');                     -- → 0
select count(*) from pg_proc where proname in ('is_organization_staff','can_use_org_library')
  and pronamespace = 'public'::regnamespace;                                        -- → 2
```

## App contract

| Surface | Shown to | Otherwise |
|---|---|---|
| Sidebar "Activity" | org admin of current org, platform admin | hidden (also while role loads) |
| ⌘K "Activity" | same | not listed |
| Header recent-activity bell, list, "View all activity" | same | hidden; no read |
| `/portal/activity-log` | same | "Only organisation admins can see this"; no read |
| Sidebar "Library", ⌘K "Library" | org admin, event organiser of a non-binned event of the org, platform admin (`m.showLibrary`) | hidden (also while the check runs) |
| Library list and Upload | org admin, event organiser of a non-binned event of the org, platform admin (`useLibraryAccess` asks `can_use_org_library`) | "Only organisation admins and event organisers can use the Library", no Upload; if the check itself fails the page is shown and the rules decide |
| Library "Delete" | org admin of current org, platform admin | hidden |
