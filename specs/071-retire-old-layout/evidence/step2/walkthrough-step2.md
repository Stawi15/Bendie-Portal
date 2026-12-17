# T031 — step 2 walk-through (2026-12-16)

Test server: :3450 from the scratch worktree, step 2 build (old-layout code deleted). TEST only.
Every role had the old `studio_shell=v1` cookie set before signing in.
The Studio 2.0 switch was left **on** for Studio Test Org this time: the app no longer reads it (step 1 already showed the switch-off case), and the developer's approval to change it covered the step 1 run only.

## Walk-through (walkthrough-3roles.json) vs step 1

240 visits (80 per role), all 200. Compared page by page with `step1/walkthrough-3roles.json` (status, final URL, heading, flags, console errors):
- **238 of 240 identical.**
- 2 differ only in the heading, both load timing: step 1 recorded the loading placeholder "Event" and step 2 the real heading.
  - platform admin, tester event Hero: step 1 "Event" (captured mid-load, see step 1 report), step 2 "tester", the same as `before-v2`.
  - org admin, summit Bendie Planner page: step 1 "Event", step 2 "Studio Test Summit 2027".
- No new console errors. The existing ones are unchanged: the summit Members 403, and the member's 403/406 errors on pages they can't read.

## Extra checks (extra-checks.json, tour-check.json)

Same results as step 1 for all three roles:
- `/portal`, Settings, `/portal/no-product`, `/portal/no-access`, an event page with `?shell=v1` and People with `?shell=v1`: all 200, inside the one layout, no retired text. The only console error is the member's existing 403 on People.
- Account menu: no layout option, no retired text.
- Settings: Copilot section only (plus Tours, and Bin for admins).
- Tours: "Welcome to Bendie Studio", 6 steps, no "Switch back" step. Platform tour: 5 steps.
- Organisations list: no Studio 2.0 column, tour marker on Copilot. Organisation page: Copilot card only.
- Copilot switch: on → off → on, still on after reload. TEST afterwards: Copilot on, Studio 2.0 table row on (both as before 071's runs).

The first attempt at the extra checks stopped at sign-in (a 20-second timeout, before anything was changed); the rerun passed.

SC-004: met. SC-001 and SC-002: still met after the deletion.
