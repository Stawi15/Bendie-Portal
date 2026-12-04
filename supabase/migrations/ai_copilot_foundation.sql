-- Copilot foundation (Feature 054, roadmap Phase 7; docs 25, 32, 34; developer decisions 2026-12-04).
--
-- 1. organization_ai: the Copilot switch per organisation. Same shape and rules as
--    organization_studio2 (049a): members read their own organisation's switch, only platform
--    admins change it, who/when stamped by the database. No row = off.
-- 2. ai_action_log: one usage record per Copilot question. Never message text, tool results or
--    contact data: organisation, event, person, page, tool names, provider/model, tokens, time,
--    outcome. Rows can be added (as yourself, in an organisation you belong to) but never changed
--    or deleted by anyone through the API.
-- 3. ai_org_usage(): this month's use for one organisation (for the limit check and the admin
--    card) and today's last-resort provider tokens across all organisations (a number only).
--
-- Additive only. Nothing existing changes.

-- 1. The switch ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_ai (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  changed_at timestamptz NOT NULL DEFAULT now(),
  changed_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.organization_ai IS
  'Feature 054: Copilot switch per organisation. Read: members of the organisation and platform admins. Write: platform admins only.';

ALTER TABLE public.organization_ai ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS organization_ai_select ON public.organization_ai;
CREATE POLICY organization_ai_select ON public.organization_ai
  FOR SELECT TO authenticated
  USING (public.portal_is_global_admin() OR public.is_organization_member(organization_id));

DROP POLICY IF EXISTS organization_ai_write_admin ON public.organization_ai;
CREATE POLICY organization_ai_write_admin ON public.organization_ai
  FOR ALL TO authenticated
  USING (public.portal_is_global_admin())
  WITH CHECK (public.portal_is_global_admin());

CREATE OR REPLACE FUNCTION public.stamp_organization_ai()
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

DROP TRIGGER IF EXISTS organization_ai_stamp ON public.organization_ai;
CREATE TRIGGER organization_ai_stamp
  BEFORE INSERT OR UPDATE ON public.organization_ai
  FOR EACH ROW EXECUTE FUNCTION public.stamp_organization_ai();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.organization_ai TO authenticated;

-- 2. Usage records ------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_action_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  event_id uuid NULL REFERENCES public.events(id) ON DELETE SET NULL,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  page text NULL CHECK (page IS NULL OR char_length(page) <= 60),
  tools jsonb NOT NULL DEFAULT '[]'::jsonb,
  provider text NULL CHECK (provider IS NULL OR provider IN ('groq', 'gemini', 'openai')),
  model text NULL CHECK (model IS NULL OR char_length(model) <= 80),
  tokens_in integer NOT NULL DEFAULT 0 CHECK (tokens_in >= 0),
  tokens_out integer NOT NULL DEFAULT 0 CHECK (tokens_out >= 0),
  ms integer NOT NULL DEFAULT 0 CHECK (ms >= 0),
  outcome text NOT NULL CHECK (outcome IN ('answered', 'limit', 'unavailable', 'failed'))
);

COMMENT ON TABLE public.ai_action_log IS
  'Feature 054: one record per Copilot question. No message text, tool results or contact data. Insert as yourself only; no update/delete.';

CREATE INDEX IF NOT EXISTS ai_action_log_org_created ON public.ai_action_log (organization_id, created_at);
CREATE INDEX IF NOT EXISTS ai_action_log_provider_created ON public.ai_action_log (provider, created_at);

ALTER TABLE public.ai_action_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_action_log_insert_self ON public.ai_action_log;
CREATE POLICY ai_action_log_insert_self ON public.ai_action_log
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND (public.portal_is_global_admin() OR public.is_organization_member(organization_id))
  );

DROP POLICY IF EXISTS ai_action_log_select ON public.ai_action_log;
CREATE POLICY ai_action_log_select ON public.ai_action_log
  FOR SELECT TO authenticated
  USING (public.portal_is_global_admin() OR user_id = auth.uid());

-- No UPDATE or DELETE policy: records can't be changed or removed through the API.
GRANT SELECT, INSERT ON public.ai_action_log TO authenticated;

-- 3. Usage summary ------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ai_org_usage(p_organization_id uuid, p_month_start timestamptz, p_day_start timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
declare
  result jsonb;
begin
  if not (public.portal_is_global_admin() or public.is_organization_member(p_organization_id)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'tokens', coalesce(sum(l.tokens_in + l.tokens_out), 0),
    'questions', count(*) filter (where l.outcome <> 'limit'),
    'refused', count(*) filter (where l.outcome = 'limit'),
    'by_provider', coalesce(
      (select jsonb_object_agg(x.provider, x.n) from (
         select provider, count(*) as n from public.ai_action_log
         where organization_id = p_organization_id and created_at >= p_month_start and provider is not null
         group by provider) x),
      '{}'::jsonb),
    'openai_today', (
      select coalesce(sum(tokens_in + tokens_out), 0) from public.ai_action_log
      where provider = 'openai' and created_at >= p_day_start)
  )
  into result
  from public.ai_action_log l
  where l.organization_id = p_organization_id and l.created_at >= p_month_start;

  return result;
end;
$$;

REVOKE ALL ON FUNCTION public.ai_org_usage(uuid, timestamptz, timestamptz) FROM public;
GRANT EXECUTE ON FUNCTION public.ai_org_usage(uuid, timestamptz, timestamptz) TO authenticated;
