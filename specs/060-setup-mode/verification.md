# Verification: 060 Setup mode (Phase 9b)

Test environment (Studio Test Summit 2027, org admin), 2026-12-07. No data changed (the checks only navigate and fill the Copilot box; the Guided build setting was turned back off).

## Static
tsc and lint clean; vitest 351 (+4 in `setupMode.test.ts`); `next build` passes. No migration, no new dependency.

## Browser (`evidence/checks-060.json`): 9/9 (after review fix 1)
- **S0** Guided build off: no step header.
- **S1** Guided build on, Speakers: "Step 3 of 7 · Speakers", "1 to do", "8 speakers with an incomplete profile", suggestions "Fill in missing bios" and "Who is missing a bio or photo?", Back "App appearance", "Next: Agenda" (`step-header-speakers.png`).
- **S2** "Fill in missing bios" opens the Copilot with "Propose these speaker bios (name: bio):" in the box, not sent (`suggestion-composed.png`).
- **S3** "Next: Agenda" opens Agenda with "Step 4 of 7 · Agenda".
- **S4** Overview: the Go-live step header; no finish panel while steps remain (the panel's rule is unit-tested).
- **P1** Phone width: header shown and wrapped, no sideways scroll (`step-header-phone.png`). **E0** no page errors.

## Walk-through (both layouts), against the icon-fix runs
- **Current layout:** 252 pages, all 200, 70 console errors as before, no differences.
- **Studio 2.0:** 252 pages, all 200, 69 console errors (was 70); one event-staff page with one error fewer; the usual Planner page caught mid-load. (The Guided build is off by default for the walk-through's users, so the header doesn't show there; it's covered by the checks above.)

## Review fix 1 (developer: "merge 9b with fix 1")
While the step header shows, the page footer's Previous/Next (next *page*) is hidden, so there's one Next and it means the next *step* (`useStepHeaderShown`). Checked: **S0** footer shown with the Guided build off; **F1** hidden with it on.
