# T018 — step 1 walk-through (2026-12-16)

Test server: :3450 from the scratch worktree, step 1 build. TEST only.
Studio Test Org's Studio 2.0 switch was **off** for the whole run (developer-approved), then turned back on.
Every role had the old `studio_shell=v1` cookie set before signing in.

## Walk-through tool (walkthrough-3roles.json, walkthrough-run.log)

| Role | Visits | Status | Flags | Console errors |
|---|---|---|---|---|
| Platform admin (stawi_admin) | 80 | all 200 | empty_state 41, error_text 37 | 1: the 403 on the summit Members page (same as before-v2) |
| Org admin (org_admin, switch off) | 80 | all 200 | empty_state 41, error_text 4, no_access 2 | 1: the same Members 403 |
| Member (event_staff) | 80 | all 200 | empty_state 18, no_access 34 | 403s on People/travel/gallery/members, plus 406 (PGRST116) on the 32 "tester" event pages: the member isn't on that event. Identical in every earlier v1 and v2 walk-through (034–053) |

**Comparison:**
- Platform admin vs `before-v2/` (same data, same day): 79 of 80 pages identical in status, final URL, heading, flags and console errors. The one difference, the tester event's Hero page, was captured mid-load (skeleton). Reloaded with a longer wait it shows heading "tester" and the same text as before; no console errors.
- Org admin and member vs the last full 3-role v2 run (`docs/bendie-revamp/walkthroughs/053-v2`): 0 pages differ in status, final URL, flags or console errors. With the Studio 2.0 switch **off** and a v1 cookie, the org admin gets exactly what Studio 2.0 users got.

## Extra checks (extra-checks.json, tour-check.json)

For all three roles, with the v1 cookie:
- `/portal`, `/portal/settings`, `/portal/no-product`, `/portal/no-access`, an event dashboard with `?shell=v1` and `/portal/people?shell=v1`: all 200, all inside the new frame (`[data-shell="v2"]`), with no retired text ("Studio 2.0", "current layout", "new layout", "switch back", the invitation).
- Account menu: no layout option and no retired text.
- Settings: "Copilot" section only (no Studio 2.0 row). Member: Copilot, Tours. Org admin: Copilot, Tours, Bin. Platform admin: Copilot (section heading + card), Tours, Bin.
- Home: no pilot invitation.
- Tour (started from Settings, because it never auto-starts in automated browsers by design): "Take the tour" → "Welcome to Bendie Studio", 6 steps, no "Switch back" step. Platform admin also "Take the platform tour", 5 steps; the Organisations step reads "…and whether the Copilot is on."

Platform admin only:
- Organisations list columns: Organisation, Bendie, Bendie Planner, Planner connection, Copilot, Events, Members, Created. No Studio 2.0 column; the tour marker sits on Copilot.
- Organisation page: the switches row holds the Copilot card only.
- Copilot switch: on → off → on, still on after a reload (its original state).

SC-001 and SC-002: met for step 1.
