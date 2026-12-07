-- Organisers can edit FAQs and speakers (Feature 061; developer decision 2026-12-07: "event
-- organizers should be able to edit FAQs and speakers").
--
-- Before: the only permissive write policy on `faqs` and `facilitators` was "Global admins can
-- manage all …", so only Stawi admins could add, change or delete them (from the pages too).
-- Now the event's hosts, organisers and admins (event_members.role in host/organizer/admin,
-- the same check the events UPDATE policy uses: is_event_host_or_organizer) can too, for their
-- own event only. The existing restrictive event-scope policies still apply (they require event
-- membership, which hosts/organisers have). Additive only: two policies per table.

DROP POLICY IF EXISTS faqs_write_event_organisers ON public.faqs;
CREATE POLICY faqs_write_event_organisers ON public.faqs
  FOR ALL TO authenticated
  USING (event_id IS NOT NULL AND public.is_event_host_or_organizer(event_id))
  WITH CHECK (event_id IS NOT NULL AND public.is_event_host_or_organizer(event_id));

DROP POLICY IF EXISTS facilitators_write_event_organisers ON public.facilitators;
CREATE POLICY facilitators_write_event_organisers ON public.facilitators
  FOR ALL TO authenticated
  USING (event_id IS NOT NULL AND public.is_event_host_or_organizer(event_id))
  WITH CHECK (event_id IS NOT NULL AND public.is_event_host_or_organizer(event_id));
