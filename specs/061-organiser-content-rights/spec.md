# Feature Specification: Organisers edit FAQs and speakers (061)

**Feature Branch**: `061-organiser-content-rights`
**Created**: 2026-12-07
**Status**: Approved (developer, 2026-12-07: "event organizers should be able to edit FAQs and speakers")
**Input**: Found in 059: on the database only "Global admins can manage all" allowed writes to `faqs` and `facilitators`, so only Stawi admins could edit them (pages and Copilot). Now the event's hosts, organisers and admins can, for their own event (the same check as event details: `is_event_host_or_organizer`), and the Copilot offers FAQ and speaker proposals to the same people.

## Requirements
- **FR-001** Migration `organiser_faqs_speakers.sql`: permissive policies on `faqs` and `facilitators` (all commands) for `is_event_host_or_organizer(event_id)`; existing restrictive event-scope policies unchanged.
- **FR-002** The Copilot offers all three proposal kinds to people who can edit the event (`canEditEventSettings`), none to others.
- **FR-003** Event staff (not host/organiser/admin) still can't edit FAQs or speakers.
