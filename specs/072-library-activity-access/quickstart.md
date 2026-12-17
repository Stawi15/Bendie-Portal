# Quickstart: validating 072

Everything runs against **TEST only** (`baqivpboykobrqlxxoph`). The developer applies the migration. Builds and browser checks run in the scratch worktree, never in the main folder.

## 1. Before applying (TEST)

Run the pre-check query from [contracts/access-rules.md](contracts/access-rules.md#production-pre-check-read-only-fr-013) on TEST and save the output as `evidence/before-policies.md`. It must match the "Before" table.

## 2. Apply (developer)

Apply `supabase/migrations/zz_org_library_activity_access.sql` to TEST. Then run the post-check (→ 10, 0, 2). Apply it a second time and rerun the post-check: same numbers, no error (SC-007).

## 3. Database checks as each role (rolled back, nothing kept)

Each check runs inside `begin; set local role authenticated; set local request.jwt.claims = '{"sub":"<user id>","role":"authenticated"}'; … rollback;`, so nothing is kept. The roles are:
- **platform admin**;
- **org admin** of Bendie Demo Org;
- **org member** (role member, event role staff — organises no event) of the same organisation;
- **event organiser** (host/organizer/admin on a Demo Org event, not an org member);
- **org attendee**;
- **someone from another organisation**.

| Check | Expected |
|---|---|
| `select count(*) from organization_assets where organization_id = <demo org>` | platform admin, org admin, organiser: all rows; member (no organiser role), attendee, other org: 0 |
| insert into `organization_assets` (own `uploaded_by`, path `<demo org>/x`) | organiser: ok; member (no organiser role), attendee, other org: refused |
| insert with someone else's `uploaded_by`, or path in another org | refused for non-platform-admins |
| delete from `organization_assets` | org admin: 1 row; staff, organiser: 0 rows |
| insert into `storage.objects` bucket `org-assets`, name `<demo org>/x` | organiser: ok; member (no organiser role), attendee: refused |
| select from `storage.objects` where bucket `org-assets` | attendee, signed-out: 0 rows |
| `select count(*) from organization_audit_log where organization_id = <demo org>` | platform admin, org admin: rows; staff, organiser, attendee: 0 |
| insert into `organization_audit_log` | everyone but platform admin: refused |
| insert into `organization_assets` as org admin, then read `organization_audit_log` | a new entry with the org admin as actor (automatic logging still works) |
| `select count(*) from teams` / `team_members` for the org | staff and admins: rows; attendee: 0 |
| update a team as org admin | ok (unchanged) |

Results are saved to `evidence/rls-checks.md` (user IDs redacted).

## 4. App checks (production build on :3450, TEST)

- **Org admin:**
  - Library shows the images, uploads work and Delete is visible.
  - Activity is in the sidebar, ⌘K and the header bell, and the upload appears there with their name.
- **Event organiser:**
  - Library shows the images, uploads work and there's no Delete.
- **Member who organises no event:**
  - Library shows "Only organisation admins and event organisers can use the Library" and no Upload.
  - There's no Activity in the sidebar, ⌘K or the header.
  - `/portal/activity-log` shows "Only organisation admins can see this".
- **Event organiser, image pickers:** each picker opens, lists the images and accepts an upload, on all 6 pages: Activities, Excursions, Expo, News, Event photos, App appearance (SC-002).
- **Platform admin:** walk-through with no new differences from the 071 converge run (SC-006).

## 5. Code checks

`npx tsc --noEmit`, `npx vitest run`, ESLint on the changed files, `next build` (54 `/portal` routes).

## 6. Clean-up

Test images uploaded during the checks are deleted through the app as the org admin. Test Activity entries stay; they are real history.
