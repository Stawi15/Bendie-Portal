-- Feature 067a — Copilot attachments and per-person limits.
-- 1. ai_action_log.attachments: counts only ({documents, sheets, pasted, findings}); never names,
--    text or values.
-- 2. Index for per-person counts.
-- 3. ai_user_usage(): the caller's own request counts (SECURITY INVOKER, so RLS applies: a person
--    only ever counts their own rows). Not counted: refusals (outcome 'limit') and approving a
--    Copilot proposal (page 'proposal:…', no AI call).
-- Safe to re-run.

ALTER TABLE public.ai_action_log
  ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.ai_action_log DROP CONSTRAINT IF EXISTS ai_action_log_attachments_shape;
ALTER TABLE public.ai_action_log
  ADD CONSTRAINT ai_action_log_attachments_shape
  CHECK (jsonb_typeof(attachments) = 'object' AND octet_length(attachments::text) <= 200);

CREATE INDEX IF NOT EXISTS ai_action_log_user_created ON public.ai_action_log (user_id, created_at);

CREATE OR REPLACE FUNCTION public.ai_user_usage(p_since timestamptz, p_day_start timestamptz)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  select jsonb_build_object(
    'recent', count(*) filter (where created_at >= p_since),
    'today', count(*) filter (where created_at >= p_day_start)
  )
  from public.ai_action_log
  where user_id = auth.uid()
    and outcome <> 'limit'
    and coalesce(page, '') not like 'proposal:%'
    and created_at >= least(p_since, p_day_start);
$$;

REVOKE ALL ON FUNCTION public.ai_user_usage(timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ai_user_usage(timestamptz, timestamptz) TO authenticated;

COMMENT ON FUNCTION public.ai_user_usage(timestamptz, timestamptz) IS
  'Feature 067a: the signed-in person''s own AI request counts since p_since and since p_day_start (outcome <> limit; proposal approvals excluded).';
