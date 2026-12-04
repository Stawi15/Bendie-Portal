-- Studio 2.0 pilot switch per organisation (Feature 049a, roadmap Phase 10; doc 35 "flags, not
-- branches"; developer decision 2026-12-04: per-organisation switch, off by default).
--
-- Why a separate table and not a column on organizations: organisation owners/admins can update
-- their own organizations row (organizations_update_owner_admin), and the pilot must be chosen by
-- Stawi (platform admins) only. Here, members can read their own organisation's switch, and only
-- platform admins can change it.
--
-- What it controls (in the app, not here): members of an organisation with the switch on see
-- "Try the new layout" and an invitation; others don't, and are kept on the current layout.
-- Platform admins can always use Studio 2.0. No row = off.
--
-- Additive only: one new table, its policies and a who/when stamp. Nothing existing changes.

CREATE TABLE IF NOT EXISTS public.organization_studio2 (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  changed_at timestamptz NOT NULL DEFAULT now(),
  changed_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.organization_studio2 IS
  'Feature 049a: Studio 2.0 pilot switch per organisation. Read: members of the organisation and platform admins. Write: platform admins only.';

ALTER TABLE public.organization_studio2 ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS organization_studio2_select ON public.organization_studio2;
CREATE POLICY organization_studio2_select ON public.organization_studio2
  FOR SELECT TO authenticated
  USING (public.portal_is_global_admin() OR public.is_organization_member(organization_id));

DROP POLICY IF EXISTS organization_studio2_write_admin ON public.organization_studio2;
CREATE POLICY organization_studio2_write_admin ON public.organization_studio2
  FOR ALL TO authenticated
  USING (public.portal_is_global_admin())
  WITH CHECK (public.portal_is_global_admin());

-- Who / when it last changed, set by the database (not trusted from the client).
CREATE OR REPLACE FUNCTION public.stamp_organization_studio2()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
begin
  new.changed_at := now();
  new.changed_by := auth.uid();
  return new;
end;
$$;

DROP TRIGGER IF EXISTS organization_studio2_stamp ON public.organization_studio2;
CREATE TRIGGER organization_studio2_stamp
  BEFORE INSERT OR UPDATE ON public.organization_studio2
  FOR EACH ROW EXECUTE FUNCTION public.stamp_organization_studio2();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.organization_studio2 TO authenticated;
