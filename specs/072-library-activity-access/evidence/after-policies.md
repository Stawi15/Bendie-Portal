# After: access rules on TEST (T005, 2026-12-17)

The developer applied `supabase/migrations/zz_org_library_activity_access.sql` to TEST (`baqivpboykobrqlxxoph`) twice in a row; both runs succeeded with no error (SC-007).

An earlier attempt had not reached TEST: the post-check then returned 0 / 4 / 0, the "before" state. That was found and reported before anything else ran. The developer then applied it in the TEST project's SQL editor.

## Post-check (after the second run)

| Check | Expected | Result |
|---|---|---|
| New policies present | 10 | **10** |
| Replaced policies left | 0 | **0** |
| New helper functions | 2 | **2** |

## Full set now (29 rows)

- **`storage.objects`, org-assets:**
  - `org_assets_admin_delete`, `org_assets_admin_insert` and `org_assets_admin_update` are kept;
  - `org_assets_files_select`, `org_assets_files_insert_library_users` and `org_assets_files_delete_org_admin` are new;
  - `org_assets_public_read` is gone.
- **`organization_assets`:**
  - the three `Global admins can …` policies are kept;
  - `org_assets_select_library_users`, `org_assets_insert_library_users` (with the `uploaded_by = auth.uid()` and `storage_path` prefix checks) and `org_assets_delete_org_admin` are new.
- **`organization_audit_log`:**
  - `Global admins can view organization audit log` is kept;
  - `org_audit_log_select_org_admin` and `org_audit_log_insert_platform_admin` are new;
  - the open `System can insert …` is gone.
- **`teams` / `team_members`:**
  - all platform-admin and org-admin write policies are kept;
  - `teams_select_org_staff` and `team_members_select_org_staff` are new;
  - the `*_select_org_member` reads are gone.

The rule text matches `contracts/access-rules.md` "After" exactly.
