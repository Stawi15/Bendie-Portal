-- Feature 066 — delete events and organisations, with a 30-day bin.
--
-- Developer decisions (2026-12-09): "Delete" moves an event or organisation to a bin; it can be
-- restored for 30 days and is then deleted for good. Organisation admins delete their own
-- organisation's events; platform admins delete any event and are the only ones who delete
-- organisations (an organisation must have no events outside the bin first). Events that use
-- Bendie Planner: the Planner event (separate database) is left untouched and is unlinked when
-- the Bendie event is deleted for good.
--
-- Additive: two columns on events and organizations, restrictive policies that hide binned rows
-- from every ordinary read and edit, and SECURITY DEFINER functions for the bin. Existing rows
-- are unaffected (deleted_at is null). Run on TEST first.

ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_events_deleted_at ON public.events (deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_organizations_deleted_at ON public.organizations (deleted_at) WHERE deleted_at IS NOT NULL;

-- Binned rows are invisible to everyone (platform admins included) and can't be edited directly;
-- the bin functions below are the only way to see, restore or delete them.
DROP POLICY IF EXISTS events_not_in_bin ON public.events;
CREATE POLICY events_not_in_bin ON public.events AS RESTRICTIVE FOR SELECT TO public USING (deleted_at IS NULL);
DROP POLICY IF EXISTS events_not_in_bin_update ON public.events;
CREATE POLICY events_not_in_bin_update ON public.events AS RESTRICTIVE FOR UPDATE TO public USING (deleted_at IS NULL);
DROP POLICY IF EXISTS organizations_not_in_bin ON public.organizations;
CREATE POLICY organizations_not_in_bin ON public.organizations AS RESTRICTIVE FOR SELECT TO public USING (deleted_at IS NULL);
DROP POLICY IF EXISTS organizations_not_in_bin_update ON public.organizations;
CREATE POLICY organizations_not_in_bin_update ON public.organizations AS RESTRICTIVE FOR UPDATE TO public USING (deleted_at IS NULL);

-- Who may move an event to the bin or restore it: platform admins, or admins of its organisation.
CREATE OR REPLACE FUNCTION public.can_delete_event(p_event_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT public.portal_is_global_admin()
      OR EXISTS (SELECT 1 FROM public.events e WHERE e.id = p_event_id AND public.is_organization_admin(e.organization_id));
$$;

CREATE OR REPLACE FUNCTION public.bin_event(p_event_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.can_delete_event(p_event_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE public.events SET deleted_at = now(), deleted_by = auth.uid() WHERE id = p_event_id AND deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_event(p_event_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_org uuid;
BEGIN
  IF NOT public.can_delete_event(p_event_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT organization_id INTO v_org FROM public.events WHERE id = p_event_id AND deleted_at IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF EXISTS (SELECT 1 FROM public.organizations WHERE id = v_org AND deleted_at IS NOT NULL) THEN
    RAISE EXCEPTION 'organization_in_bin';
  END IF;
  UPDATE public.events SET deleted_at = NULL, deleted_by = NULL WHERE id = p_event_id;
END;
$$;

-- Deletes an event for good: first every row that points at it (rows whose link would only be
-- cleared, like sessions, speakers, FAQs, posts and chats, are removed too, and the content-audit
-- triggers still find the event), then the event. Keeps people's profiles and Copilot usage
-- records. Sub-events go the same way. Internal: callers check rights.
CREATE OR REPLACE FUNCTION public.purge_event_internal(p_event_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  r record;
  v_child uuid;
BEGIN
  -- Sub-events (events pointing at this event) first.
  FOR r IN
    SELECT a.attname AS col
      FROM pg_constraint c
      JOIN LATERAL unnest(c.conkey, c.confkey) AS k(child_att, parent_att) ON true
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.child_att
      JOIN pg_attribute pa ON pa.attrelid = c.confrelid AND pa.attnum = k.parent_att AND pa.attname = 'id'
     WHERE c.contype = 'f' AND c.conrelid = 'public.events'::regclass AND c.confrelid = 'public.events'::regclass
  LOOP
    FOR v_child IN EXECUTE format('SELECT id FROM public.events WHERE %I = $1', r.col) USING p_event_id LOOP
      PERFORM public.purge_event_internal(v_child);
    END LOOP;
  END LOOP;

  FOR r IN
    SELECT c.conrelid::regclass AS tbl, a.attname AS col
      FROM pg_constraint c
      JOIN LATERAL unnest(c.conkey, c.confkey) AS k(child_att, parent_att) ON true
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.child_att
      JOIN pg_attribute pa ON pa.attrelid = c.confrelid AND pa.attnum = k.parent_att AND pa.attname = 'id'
     WHERE c.contype = 'f' AND c.confrelid = 'public.events'::regclass
       AND c.conrelid NOT IN ('public.events'::regclass, 'public.event_content_audit_log'::regclass,
                              'public.profiles'::regclass, 'public.ai_action_log'::regclass)
  LOOP
    EXECUTE format('DELETE FROM %s WHERE %I = $1', r.tbl, r.col) USING p_event_id;
  END LOOP;

  DELETE FROM public.events WHERE id = p_event_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.purge_organization_internal(p_org_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  r record;
  v_event uuid;
BEGIN
  FOR v_event IN SELECT id FROM public.events WHERE organization_id = p_org_id LOOP
    PERFORM public.purge_event_internal(v_event);
  END LOOP;
  FOR r IN
    SELECT c.conrelid::regclass AS tbl, a.attname AS col
      FROM pg_constraint c
      JOIN LATERAL unnest(c.conkey, c.confkey) AS k(child_att, parent_att) ON true
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.child_att
      JOIN pg_attribute pa ON pa.attrelid = c.confrelid AND pa.attnum = k.parent_att AND pa.attname = 'id'
     WHERE c.contype = 'f' AND c.confrelid = 'public.organizations'::regclass
       AND c.conrelid NOT IN ('public.events'::regclass, 'public.organization_audit_log'::regclass,
                              'public.profiles'::regclass, 'public.ai_action_log'::regclass)
  LOOP
    EXECUTE format('DELETE FROM %s WHERE %I = $1', r.tbl, r.col) USING p_org_id;
  END LOOP;
  DELETE FROM public.organizations WHERE id = p_org_id;
END;
$$;

-- Platform admins: delete a binned event for good now.
CREATE OR REPLACE FUNCTION public.purge_event(p_event_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.portal_is_global_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.events WHERE id = p_event_id AND deleted_at IS NOT NULL) THEN RAISE EXCEPTION 'not_in_bin'; END IF;
  PERFORM public.purge_event_internal(p_event_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.bin_organization(p_org_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.portal_is_global_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF EXISTS (SELECT 1 FROM public.events WHERE organization_id = p_org_id AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'organization_has_events';
  END IF;
  UPDATE public.organizations SET deleted_at = now(), deleted_by = auth.uid() WHERE id = p_org_id AND deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_organization(p_org_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.portal_is_global_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE public.organizations SET deleted_at = NULL, deleted_by = NULL WHERE id = p_org_id AND deleted_at IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.purge_organization(p_org_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.portal_is_global_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org_id AND deleted_at IS NOT NULL) THEN RAISE EXCEPTION 'not_in_bin'; END IF;
  PERFORM public.purge_organization_internal(p_org_id);
END;
$$;

-- Deletes for good whatever has been in the bin for more than 30 days. No scheduler is installed,
-- so the bin calls this when it opens; safe for anyone to call (it only removes expired items).
CREATE OR REPLACE FUNCTION public.purge_expired_bin()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_n integer := 0;
BEGIN
  FOR v_id IN SELECT id FROM public.events WHERE deleted_at < now() - interval '30 days' LOOP
    PERFORM public.purge_event_internal(v_id);
    v_n := v_n + 1;
  END LOOP;
  FOR v_id IN SELECT id FROM public.organizations WHERE deleted_at < now() - interval '30 days' LOOP
    PERFORM public.purge_organization_internal(v_id);
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END;
$$;

-- What's in the bin that the caller may see: platform admins everything, organisation admins their
-- organisations' events. Organisations in the bin are listed for platform admins only.
CREATE OR REPLACE FUNCTION public.list_bin()
RETURNS TABLE (
  kind text,
  id uuid,
  name text,
  organization_id uuid,
  organization_name text,
  deleted_at timestamptz,
  deleted_by_name text,
  purge_at timestamptz,
  uses_planner boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT 'event', e.id, e.name, e.organization_id, o.name, e.deleted_at,
         p.full_name, e.deleted_at + interval '30 days',
         EXISTS (SELECT 1 FROM public.event_planner_links l WHERE l.event_id = e.id)
    FROM public.events e
    JOIN public.organizations o ON o.id = e.organization_id
    LEFT JOIN public.profiles p ON p.id = e.deleted_by
   WHERE e.deleted_at IS NOT NULL
     AND (public.portal_is_global_admin() OR public.is_organization_admin(e.organization_id))
  UNION ALL
  SELECT 'organization', o.id, o.name, o.id, o.name, o.deleted_at,
         p.full_name, o.deleted_at + interval '30 days', false
    FROM public.organizations o
    LEFT JOIN public.profiles p ON p.id = o.deleted_by
   WHERE o.deleted_at IS NOT NULL AND public.portal_is_global_admin()
   ORDER BY 6 DESC;
$$;

REVOKE ALL ON FUNCTION public.purge_event_internal(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.purge_organization_internal(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.can_delete_event(uuid), public.bin_event(uuid), public.restore_event(uuid), public.purge_event(uuid),
  public.bin_organization(uuid), public.restore_organization(uuid), public.purge_organization(uuid),
  public.purge_expired_bin(), public.list_bin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_delete_event(uuid), public.bin_event(uuid), public.restore_event(uuid), public.purge_event(uuid),
  public.bin_organization(uuid), public.restore_organization(uuid), public.purge_organization(uuid),
  public.purge_expired_bin(), public.list_bin() TO authenticated;

-- Checks (expect): 2 columns on each table; 4 restrictive policies; 11 functions.
-- SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('events','organizations') AND column_name IN ('deleted_at','deleted_by');  -- 4
-- SELECT count(*) FROM pg_policies WHERE policyname LIKE '%not_in_bin%' AND permissive = 'RESTRICTIVE';  -- 4
-- SELECT count(*) FROM pg_proc WHERE proname IN ('can_delete_event','bin_event','restore_event','purge_event_internal','purge_organization_internal','purge_event','bin_organization','restore_organization','purge_organization','purge_expired_bin','list_bin');  -- 11
