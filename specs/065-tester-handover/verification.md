# Verification: 065 Tester handover

Test environment, 2026-12-09; production build in a scratch worktree.

- Demo data (`seed_demo_org.py`): Bendie Demo Org with Studio 2.0 and Copilot on; Nairobi Tech Summit 2027 (Bendie + Planner; 4 speakers, 8 sessions, 4 FAQs), Mombasa Leadership Retreat 2027 (Bendie + Planner, Planner provisioning succeeded; 3, 7, 3), Kigali Partner Forum 2027 (Bendie only; 2, 5, 2). Found while writing it: the event route needs a UUID idempotency key, and reads of `events` must ask only for `id` (column grants), as the app does.
- Type-check and lint clean; unit tests 363/363 (new: tour chapters per page, order Studio 2.0 → platform, skip and replay, stored state, step length/sentence case).
- Browser (`evidence/checks-065.json`): **20/20**.
  - Platform admin: tour starts on its own with focus on Next (T1); organisation part, 7 steps incl. the product note on Home (T2); platform tour follows beside its highlight (T3, T4); Organisations and organisation parts (T5, T6); event part in Bendie Demo Org incl. Guided build and Copilot (T7); seen tours don't restart (T8); Settings: both tours and both switches (S1, S2); replay from Settings, Escape closes (S3, S4); ⌘K entries (K1).
  - Organisation admin: Skip tour sticks (K2); Settings read-only On/On, one tour (S5).
  - Automated browser: no tour on its own (A1). Current layout: status card, no tours (V1). No page errors (E1–E3).
- Found and fixed while checking: the guided build switch appears ~1 s after an event page loads, so the tour now waits up to ~4 s for its controls; the product switch is hidden on Home by design, so that step is a note there.
- Screenshots: `tour-product-switch.png`, `tour-platform.png`, `tour-org-switches.png`, `tour-copilot.png`, `settings-platform-admin.png`, `settings-org-admin.png`.
- Walk-through vs the 053 runs: v1 and v2 each 252/252 pages load (200); console errors 70 vs 70. Differences are all on the test platform admin's pages, whose current organisation is now Bendie Demo Org: empty People (it has no members) and an "error_text" flag that is the walk-through's text match on the `error` icon name inside the demo events' "Not ready" / "1 blocking" chips (no error message on the page; checked). No new failures. A future baseline should be taken with the demo organisation present.
