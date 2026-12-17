-- Feature 072 — Library, Activity and Teams access.
--
-- Why: three organisation-level areas were built when only Stawi's platform
-- admins used the portal, and their rules were never widened for clients:
--   * the Library (organization_assets + the public `org-assets` bucket) was
--     listable, uploadable and deletable by platform admins only, so every
--     image picker failed for client org admins, staff and event organisers;
--     and anyone (even signed out) could LIST every organisation's file names;
--   * the organisation Activity history (organization_audit_log) was readable
--     by platform admins only, while its INSERT policy was `true`, so any
--     signed-in user could add fake history to any organisation;
--   * Teams were readable by any organisation member, which includes the
--     organisation's attendees.
--
-- What (spec/plan: specs/072-library-activity-access/, contract:
-- contracts/access-rules.md):
--   * two caller-only helpers (no user-id parameter, so they can't be used to
--     probe other people's roles):
--       is_organization_staff()  owner/admin/member — used for Teams reads;
--       can_use_org_library()    org admins (owner/admin) and host/organizer/admin
--                                of a non-binned event of the org. Plain members
--                                are NOT Library users (decision 2026-12-17);
--   * 10 policies added; 4 policies replaced (the open audit-log insert, the
--     open org-assets listing, and the two Teams reads that let attendees in).
--   * Every existing platform-admin policy ("Global admins can …",
--     org_assets_admin_*) and the Teams org-admin write policies are KEPT.
--   * Automatic logging is unaffected: log_org_content_change() and
--     log_organization_product_change() are SECURITY DEFINER.
--
-- Named zz_ so it sorts after the files whose policies it replaces
-- (constitution III). Rerunnable: functions use CREATE OR REPLACE and every
-- policy is dropped (IF EXISTS) before it is created.
--
-- Rollout: TEST first (developer applies). Production = runbook migration 6,
-- after the read-only pre-check in contracts/access-rules.md, and BEFORE the
-- 072 app code is deployed.

begin;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Organisation staff: owner, admin or member (attendees are not staff).
create or replace function public.is_organization_staff(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members om
    where om.organization_id = org_id
      and om.user_id = auth.uid()
      and om.role in ('owner', 'admin', 'member')
  )
$$;

-- Library users: org admins (owner/admin), or a host/organizer/admin of an
-- event of that organisation that is not in the bin. Plain org members are NOT
-- Library users on their own (developer decision 2026-12-17: in production most
-- "member" rows are people who only attend events). SECURITY DEFINER bypasses
-- the bin's restrictive "not in bin" policies, so deleted_at is checked here.
create or replace function public.can_use_org_library(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_organization_admin(org_id, auth.uid())
      or exists (
        select 1
        from public.event_members em
        join public.events e on e.id = em.event_id
        where e.organization_id = org_id
          and e.deleted_at is null
          and em.user_id = auth.uid()
          and em.role in ('host', 'organizer', 'admin')
      )
$$;

-- ---------------------------------------------------------------------------
-- Library list (organization_assets)
-- ---------------------------------------------------------------------------

drop policy if exists org_assets_select_library_users on public.organization_assets;
create policy org_assets_select_library_users on public.organization_assets
  for select using (public.can_use_org_library(organization_id));

drop policy if exists org_assets_insert_library_users on public.organization_assets;
create policy org_assets_insert_library_users on public.organization_assets
  for insert with check (
    public.can_use_org_library(organization_id)
    and uploaded_by = auth.uid()
    and storage_path like organization_id::text || '/%'
  );

drop policy if exists org_assets_delete_org_admin on public.organization_assets;
create policy org_assets_delete_org_admin on public.organization_assets
  for delete using (public.is_organization_admin(organization_id, auth.uid()));

-- ---------------------------------------------------------------------------
-- Library files (storage.objects, bucket org-assets; path = {organisation id}/…)
-- The bucket is public: image links (/object/public/…) keep working without
-- these policies. Only listing and changing files are restricted.
-- ---------------------------------------------------------------------------

drop policy if exists org_assets_public_read on storage.objects;

drop policy if exists org_assets_files_select on storage.objects;
create policy org_assets_files_select on storage.objects
  for select using (
    bucket_id = 'org-assets'
    and (
      public.portal_is_global_admin()
      or public.can_use_org_library(public.try_uuid(split_part(name, '/', 1)))
    )
  );

drop policy if exists org_assets_files_insert_library_users on storage.objects;
create policy org_assets_files_insert_library_users on storage.objects
  for insert with check (
    bucket_id = 'org-assets'
    and public.can_use_org_library(public.try_uuid(split_part(name, '/', 1)))
  );

drop policy if exists org_assets_files_delete_org_admin on storage.objects;
create policy org_assets_files_delete_org_admin on storage.objects
  for delete using (
    bucket_id = 'org-assets'
    and public.is_organization_admin(public.try_uuid(split_part(name, '/', 1)), auth.uid())
  );

-- ---------------------------------------------------------------------------
-- Activity (organization_audit_log)
-- ---------------------------------------------------------------------------

drop policy if exists "System can insert organization audit log entries" on public.organization_audit_log;

drop policy if exists org_audit_log_select_org_admin on public.organization_audit_log;
create policy org_audit_log_select_org_admin on public.organization_audit_log
  for select using (public.is_organization_admin(organization_id, auth.uid()));

-- Only the platform-admin "product added to an event" route writes directly
-- (logProductHistory); the triggers are SECURITY DEFINER and need no policy.
drop policy if exists org_audit_log_insert_platform_admin on public.organization_audit_log;
create policy org_audit_log_insert_platform_admin on public.organization_audit_log
  for insert with check (public.portal_is_global_admin());

-- ---------------------------------------------------------------------------
-- Teams: reads for organisation staff only (writes unchanged)
-- ---------------------------------------------------------------------------

drop policy if exists teams_select_org_member on public.teams;
drop policy if exists teams_select_org_staff on public.teams;
create policy teams_select_org_staff on public.teams
  for select using (public.is_organization_staff(organization_id));

drop policy if exists team_members_select_org_member on public.team_members;
drop policy if exists team_members_select_org_staff on public.team_members;
create policy team_members_select_org_staff on public.team_members
  for select using (
    exists (
      select 1 from public.teams t
      where t.id = team_members.team_id
        and public.is_organization_staff(t.organization_id)
    )
  );

commit;

-- ---------------------------------------------------------------------------
-- Post-check (expect 10, 0, 2):
--
-- select count(*) from pg_policies where policyname in (
--   'org_assets_select_library_users','org_assets_insert_library_users','org_assets_delete_org_admin',
--   'org_assets_files_select','org_assets_files_insert_library_users','org_assets_files_delete_org_admin',
--   'org_audit_log_select_org_admin','org_audit_log_insert_platform_admin',
--   'teams_select_org_staff','team_members_select_org_staff');
-- select count(*) from pg_policies where policyname in (
--   'System can insert organization audit log entries','org_assets_public_read',
--   'teams_select_org_member','team_members_select_org_member');
-- select count(*) from pg_proc where proname in ('is_organization_staff','can_use_org_library')
--   and pronamespace = 'public'::regnamespace;
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Rollback (run by hand only if needed; restores the "Before" set exactly):
--
-- begin;
-- drop policy if exists org_assets_select_library_users on public.organization_assets;
-- drop policy if exists org_assets_insert_library_users on public.organization_assets;
-- drop policy if exists org_assets_delete_org_admin on public.organization_assets;
-- drop policy if exists org_assets_files_select on storage.objects;
-- drop policy if exists org_assets_files_insert_library_users on storage.objects;
-- drop policy if exists org_assets_files_delete_org_admin on storage.objects;
-- drop policy if exists org_audit_log_select_org_admin on public.organization_audit_log;
-- drop policy if exists org_audit_log_insert_platform_admin on public.organization_audit_log;
-- drop policy if exists teams_select_org_staff on public.teams;
-- drop policy if exists team_members_select_org_staff on public.team_members;
-- create policy org_assets_public_read on storage.objects
--   for select using (bucket_id = 'org-assets');
-- create policy "System can insert organization audit log entries" on public.organization_audit_log
--   for insert with check (true);
-- create policy teams_select_org_member on public.teams
--   for select using (is_organization_member(organization_id, auth.uid()));
-- create policy team_members_select_org_member on public.team_members
--   for select using (exists (select 1 from teams t
--     where t.id = team_members.team_id and is_organization_member(t.organization_id, auth.uid())));
-- drop function if exists public.can_use_org_library(uuid);
-- drop function if exists public.is_organization_staff(uuid);
-- commit;
-- ---------------------------------------------------------------------------
