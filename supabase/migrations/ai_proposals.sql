-- Copilot proposals (Feature 059, roadmap Phase 9a; doc 27 "Proposal lifecycle"; developer
-- decisions 2026-12-07).
--
-- A proposal is a change the Copilot suggests: per record, the values before and after and the
-- record's version (updated_at) when it was proposed. Nothing changes until the person who asked
-- approves it in the app; the app then re-checks the version (stale if the record changed), saves
-- through the same code the pages use (so the existing content audit records the person), and
-- stores what it applied so it can be undone for 24 hours.
--
-- Only the person who asked can see or change their proposals (and only in an organisation they
-- belong to). No delete through the API. Additive only.

CREATE TABLE IF NOT EXISTS public.ai_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('speakers', 'faqs', 'event_details')),
  summary text NOT NULL CHECK (char_length(summary) <= 300),
  -- [{ id, record_id|null, label, before: {field: value}, after: {field: value}, version|null }]
  items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'applied', 'rejected', 'stale', 'failed', 'undone')),
  -- What was actually applied (selected items, edits, created record ids), for undo.
  applied jsonb NULL,
  decided_at timestamptz NULL,
  undone_at timestamptz NULL
);

COMMENT ON TABLE public.ai_proposals IS
  'Feature 059: Copilot change proposals. Visible to and changed by the person who asked only; applied by the app after their approval; undo within 24 h.';

CREATE INDEX IF NOT EXISTS ai_proposals_user_created ON public.ai_proposals (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_proposals_event ON public.ai_proposals (event_id);

ALTER TABLE public.ai_proposals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_proposals_select_own ON public.ai_proposals;
CREATE POLICY ai_proposals_select_own ON public.ai_proposals
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS ai_proposals_insert_own ON public.ai_proposals;
CREATE POLICY ai_proposals_insert_own ON public.ai_proposals
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND status = 'pending'
    AND (public.portal_is_global_admin() OR public.is_organization_member(organization_id))
  );

DROP POLICY IF EXISTS ai_proposals_update_own ON public.ai_proposals;
CREATE POLICY ai_proposals_update_own ON public.ai_proposals
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- The content of a proposal can't be changed after it's made (doc 27: editing makes a new one);
-- only its status and what was applied.
CREATE OR REPLACE FUNCTION public.ai_proposals_freeze()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
begin
  if new.organization_id <> old.organization_id or new.event_id <> old.event_id or new.user_id <> old.user_id
     or new.kind <> old.kind or new.items <> old.items or new.summary <> old.summary or new.created_at <> old.created_at then
    raise exception 'A proposal can''t be changed; make a new one' using errcode = '42501';
  end if;
  return new;
end;
$$;

DROP TRIGGER IF EXISTS ai_proposals_freeze ON public.ai_proposals;
CREATE TRIGGER ai_proposals_freeze
  BEFORE UPDATE ON public.ai_proposals
  FOR EACH ROW EXECUTE FUNCTION public.ai_proposals_freeze();

-- No DELETE policy: proposals stay as the record of what was suggested and decided.
GRANT SELECT, INSERT, UPDATE ON public.ai_proposals TO authenticated;
