# Studio 2.0 pilot: organiser session guide (stage 1, test environment)

For: whoever runs the sessions at Stawi. With: 3–5 organisers (internal Stawi people, ideally
one who has never used Bendie Studio). Time: about 40 minutes each. Where: the **test**
environment (synthetic data only, so nobody can break a real event).

The goal is to find out, before a client sees it, whether Studio 2.0 is **demonstrably easier**
(doc 38): do people know what to do next, and do they find what they need?

## Before the session

- [ ] The organiser has a test account in **Studio Test Org** (the pilot switch is on there).
- [ ] Sign them in on a clean browser (or a private window) so they see the invitation.
- [ ] Have the event "Studio Test Summit 2027" open in another tab for yourself.
- [ ] Recording: screen + voice, with their permission. Note the time each task starts and ends.
- [ ] Say: "We're testing the software, not you. Think aloud. There are no wrong answers."

Half the organisers start in the **current layout**, half in **Studio 2.0**, then they swap
for tasks 1–5, so each task is timed in both layouts. Don't help unless they're stuck for 2
minutes; then note "assisted".

## Tasks (time each, count wrong turns)

| # | Task (read it out) | Done when | Measures (doc 38) |
|---|---|---|---|
| 1 | "Create a new event called *Pilot Test [your name]* for next month, for the attendee app only." | They land in the new event | Time to create (J1); decisions |
| 2 | "For the Summit, find where you'd add an **emergency contact**." | The Emergency page is open | Time to locate a feature |
| 3 | "Find the **flights** for the Summit's participants." (The Summit has no Planner: it should be explained.) | They find out it isn't available, and why | Locate; unavailable features explained |
| 4 | "Add a speaker, *Test Speaker*, and put them on the *Opening keynote* session." | Speaker shown on the session | Agenda/speaker setup time; repeated data entry |
| 5 | "What still needs doing before the Summit can go live?" | They name at least two open items | Readiness: "I knew what to do next" |
| 6 | (Studio 2.0 only) "Turn on the guided build and get one more step done." | A step turns to Done | Guided journey |
| 7 | (Studio 2.0 only) "Export the Summit's speaker list to Excel." | File downloaded | Export |
| 8 | (Studio 2.0 only) "Using only the keyboard, jump to the Agenda of the other event." | Agenda open | Palette (⌘K) |
| 9 | (Studio 2.0, Copilot on) "Ask Copilot to add an FAQ: *Is parking free? Yes, on site.* Check it and approve it." | The FAQ appears on the FAQs page | Proposals (9a): approve without help |
| 10 | (Studio 2.0) "On the Agenda, import from this PDF" (give `specs/055-ai-document-import/fixtures/programme-day-two.pdf`). | Sessions in the preview, ready to import (don't import) | Document reading (055) |
| 11 | (Studio 2.0) "Turn on the guided build and use the step header to get from Speakers to the next step." | The next step's page is open | Setup mode (9b) |

Clean-up: delete nothing during the session (task 9's FAQ can be undone from its card within 24 hours). Afterwards, tell the developer which test events
were created ("Pilot Test …"); they're removed with the test-only clean-up tool.

## After the tasks: two questions (1–5 scale, for each layout)

1. "I knew what to do next." (1 = never, 5 = always)
2. "I found what I needed." (1 = never, 5 = always)

Then: "What was the most confusing moment? What would you change first?"

## Recording results

One row per organiser per task in `specs/049-pilot/session-results.md`:

| Organiser | Layout first | Task | Layout | Time (s) | Wrong turns | Assisted | Notes |
|---|---|---|---|---|---|---|---|

And the two ratings per layout. Compare the medians with `docs/bendie-revamp/baselines/` (the
scripted numbers) and doc 38's proposed targets. Sentry (project `bendie-studio`, environment
`test`) shows any errors they hit, tagged by layout and page.

---

# Pilot checklist: moving to stage 2 (one friendly client, production)

Stage 2 starts only when every box is ticked (doc 35: pilot users on the flag ≥1 week, no
regressions).

**Code and data**
- [ ] `redesign` pushed and reviewed; merged to `main` and deployed (developer).
- [ ] `supabase/migrations/studio2_organization_pilot.sql` applied to **production** (developer). Check: the table exists with RLS on; no rows (so nobody is in the pilot yet).
- [ ] Production env: `NEXT_PUBLIC_SENTRY_DSN` (project `bendie-studio`) and `NEXT_PUBLIC_SENTRY_ENVIRONMENT=production` (developer).
- [ ] Production smoke test as a Stawi admin: Studio 2.0 opens; an organisation *not* in the pilot sees no "Try the new layout".

**Stage 1 evidence**
- [ ] 3–5 organiser sessions done; results recorded; the two ratings are higher (or equal) in Studio 2.0.
- [ ] No open serious/critical accessibility findings on the pages they used (axe, `baseline.py`).
- [ ] Sentry (test): no new error types from Studio 2.0 during the sessions.
- [x] Open decisions settled (050): vehicles with trip history get an accurate message; Library/Activity show an honest "managed by Stawi" note for non-Stawi users; Planner test fixtures kept.
- [ ] If the client needs their own Library images or the organisation activity log: a database change to open them to org admins (applied to test, then production).

**Turning it on for the client**
- [ ] The client agrees (they're told it's a pilot, what's new, and that they can switch back any time from the account menu).
- [ ] A Stawi admin turns on "Studio 2.0 pilot" on the client's organisation page.
- [ ] Watch Sentry (environment `production`, tag `studio_org` = the client's organisation) daily for a week.
- [ ] After a week: a short call with the client using the two questions above; decide to continue, widen, or switch off (turning the switch off moves everyone back at once).
