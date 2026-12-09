# Verification: 064 Platform admin shortcuts

Test environment, 2026-12-09; production build in a scratch worktree. No data changed.

- Type-check and lint clean; unit tests 356/356 (new: platform list, active rule incl. look-alike path, Games library breadcrumb, ⌘K entries and keywords).
- Browser (`evidence/checks-064.json`): **20/20** in both layouts.
  - Platform admin: sidebar Platform section with the three links (S1); switcher no longer has "Manage organisations" (S2); Organisations current on the list and on one organisation (S3, S4); list columns Studio 2.0 / Copilot with Studio Test Org On / On (L1, L2); switches first on the organisation page, in view at 1440×900 (D1); ⌘K "copilot" → Organisations · Platform (K1); Games library breadcrumb (B1); no page errors (E0).
  - Organisation admin: no Platform section, no platform items in ⌘K (N1).
- Not testable on test data: an "Off" cell (the test database has one organisation, with both switches on). The Off branch is plain text in `SwitchState`.
- Screenshots: `sidebar-platform-v2.png`, `organisations-list.png`, `organisation-page.png`.
- Production note: until the runbook migrations are run, the two list columns are hidden and the two cards show "Couldn't read…" (as before).
- Walk-through vs the 053 runs: v1 and v2 each 252/252 pages load (200); console errors 69 vs 70 on each. Differences are run-to-run noise on pages 064 doesn't touch (dashboard `?product=bendie`, one fewer console error on an event-staff no-access page, a Planner logistics page caught before/after its empty state). No new failures.
