# Data model: Library, Activity and Teams access (072)

No tables or columns change. Only access rules and two helper functions are added.

## Entities (unchanged structure)

| Entity | Table | Key fields for access |
|---|---|---|
| Library image | `organization_assets` | `organization_id`, `storage_path` (`{organization_id}/…`), `uploaded_by` |
| Library file | `storage.objects` (bucket `org-assets`, public) | `name` = `{organization_id}/{uuid}-{file name}` |
| Activity entry | `organization_audit_log` | `organization_id`, `table_name`, `action` (INSERT/UPDATE/DELETE), `actor_user_id` |
| Team | `teams` | `organization_id` |
| Team member | `team_members` | `team_id` → `teams.organization_id`, `user_id` |
| Organisation membership | `organization_members` | `organization_id`, `user_id`, `role` ∈ owner, admin, member, attendee |
| Event membership | `event_members` | `event_id` → `events.organization_id`, `user_id`, `role` ∈ host, organizer, admin, staff, speaker, attendee |

## New helper functions

| Function | True when (for `auth.uid()`) |
|---|---|
| `is_organization_staff(org_id uuid)` | an `organization_members` row for `org_id` with role owner, admin or member |
| `can_use_org_library(org_id uuid)` | `is_organization_admin(org_id, auth.uid())` (owner/admin; narrowed 2026-12-17, plain members excluded), or an `event_members` row with role host, organizer or admin on an event whose `organization_id = org_id` and `deleted_at is null` (not in the bin) |

Both are SQL, STABLE, SECURITY DEFINER, `search_path = public`. Neither takes a user ID.

## Access matrix after 072

| Who | Library list / files | Upload | Delete | Activity read | Activity insert | Teams read | Teams write |
|---|---|---|---|---|---|---|---|
| Platform admin | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Org admin (owner/admin) | ✓ | ✓ | ✓ | ✓ | – (automatic only) | ✓ | ✓ |
| Org member (role member), organises none of its events | – (Library page shows "Only organisation admins and event organisers can use the Library") | – | – | – | – | ✓ | – |
| Org member who is also an event organiser | ✓ | ✓ | – | – | – | ✓ | – |
| Event organiser (host/organizer/admin), not an org member | ✓ | ✓ | – | – | – | – | – |
| Org attendee / event attendee or speaker | – (links still load) | – | – | – | – | – | – |
| Anyone, other organisation | – | – | – | – | – | – | – |

"Automatic only" means the SECURITY DEFINER triggers still record changes made by everyone with rights to make them.
