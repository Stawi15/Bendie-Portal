# Before: access rules on TEST (T001, 2026-12-17)

Read-only pre-check from `contracts/access-rules.md`, run on TEST (`baqivpboykobrqlxxoph`). 23 rows. **Matches the contract's "Before" table.**

| Table | Policy | Cmd | Rule |
|---|---|---|---|
| storage.objects | org_assets_admin_delete | DELETE | `bucket_id = 'org-assets' AND portal_is_global_admin()` |
| storage.objects | org_assets_admin_insert | INSERT | `bucket_id = 'org-assets' AND portal_is_global_admin()` |
| storage.objects | org_assets_public_read | SELECT | `bucket_id = 'org-assets'` |
| storage.objects | org_assets_admin_update | UPDATE | `bucket_id = 'org-assets' AND portal_is_global_admin()` |
| organization_assets | Global admins can delete organization assets | DELETE | `portal_is_global_admin()` |
| organization_assets | Global admins can insert organization assets | INSERT | `portal_is_global_admin()` |
| organization_assets | Global admins can view organization assets | SELECT | `portal_is_global_admin()` |
| organization_audit_log | System can insert organization audit log entries | INSERT | `true` |
| organization_audit_log | Global admins can view organization audit log | SELECT | `portal_is_global_admin()` |
| team_members | Global admins can delete team members | DELETE | `portal_is_global_admin()` |
| team_members | team_members_delete_org_admin | DELETE | `EXISTS (teams t … is_organization_admin(t.organization_id, auth.uid()))` |
| team_members | Global admins can insert team members | INSERT | `portal_is_global_admin()` |
| team_members | team_members_insert_org_admin | INSERT | `EXISTS (teams t … is_organization_admin(t.organization_id, auth.uid()) AND is_organization_member(t.organization_id, team_members.user_id))` |
| team_members | Global admins can view team members | SELECT | `portal_is_global_admin()` |
| team_members | team_members_select_org_member | SELECT | `EXISTS (teams t … is_organization_member(t.organization_id, auth.uid()))` |
| teams | Global admins can delete teams | DELETE | `portal_is_global_admin()` |
| teams | teams_delete_org_admin | DELETE | `is_organization_admin(organization_id, auth.uid())` |
| teams | Global admins can insert teams | INSERT | `portal_is_global_admin()` |
| teams | teams_insert_org_admin | INSERT | `is_organization_admin(organization_id, auth.uid())` |
| teams | Global admins can view teams | SELECT | `portal_is_global_admin()` |
| teams | teams_select_org_member | SELECT | `is_organization_member(organization_id, auth.uid())` |
| teams | Global admins can update teams | UPDATE | `portal_is_global_admin()` |
| teams | teams_update_org_admin | UPDATE | `is_organization_admin(organization_id, auth.uid())` |

For production, the developer runs the same query; it must return these 23 rows.
