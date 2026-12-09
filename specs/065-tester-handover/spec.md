# 065 Tester handover: demo organisation, Settings switches, guided tours

Developer request 2026-12-09: testers (all platform admins) need sample data away from live clients; a combined tour of what's new for everyone and one for platform admins; and "in the settings I can't turn on Copilot". Developer chose the TEST database for the sample data (live has neither Studio 2.0 nor its tables yet).

## Requirements
- **FR-001** Bendie Demo Org on the TEST database: Bendie + Bendie Planner (a new Planner test organisation), Studio 2.0 and Copilot on, three upcoming events with descriptions, speakers, sessions and FAQs (two with Planner, one Bendie only). Created through the app's routes and access rules by `docs/bendie-revamp/tools/seed_demo_org.py` (test only, re-runnable).
- **FR-002** Organisation Settings shows "Studio 2.0 and Copilot": platform admins get the two switches (as on Platform › Organisations); everyone else sees On/Off and who changes them.
- **FR-003** "What's new in Studio 2.0" tour for everyone in Studio 2.0: an organisation part (sidebar, products, search, new event, switching back) and an event part (event pages, guided build, Copilot, side panels), each pointing at the real controls.
- **FR-004** "Platform tools" tour for platform admins: the Platform section, the Organisations columns, and an organisation's switches; it follows the first tour.
- **FR-005** Tours start on their own once, a moment after the page settles, never over an open dialog or in automated browsers; "Skip tour" stops a tour for good; Settings and ⌘K replay them. Progress is per user, in that browser. The current layout shows no tours.
- **FR-006** Steps whose control isn't on screen are left out (the product switch step becomes a note on Home); keyboard: focus moves to the tour, Escape closes it, focus returns.

Out of scope: deleting events/organisations (proposal awaiting decisions), a hosted test website (needs the developer's Vercel settings), production changes.
