# Verification: 060 Setup mode (Phase 9b)

Test environment (Studio Test Summit 2027, org admin), 2026-12-07. No data changed (the checks only navigate and fill the Copilot box; the Guided build setting was turned back off).

## Static
tsc and lint clean; vitest 351 (+4 in `setupMode.test.ts`); `next build` passes. No migration, no new dependency.

## Browser (`evidence/checks-060.json`): 8/8
- **S0** Guided build off: no step header.
- **S1** Guided build on, Speakers: "Step 3 of 7 · Speakers", "1 to do", "8 speakers with an incomplete profile", suggestions "Fill in missing bios" and "Who is missing a bio or photo?", Back "App appearance", "Next: Agenda" (`step-header-speakers.png`).
- **S2** "Fill in missing bios" opens the Copilot with "Propose these speaker bios (name: bio):" in the box, not sent (`suggestion-composed.png`).
- **S3** "Next: Agenda" opens Agenda with "Step 4 of 7 · Agenda".
- **S4** Overview: the Go-live step header; no finish panel while steps remain (the panel's rule is unit-tested).
- **P1** Phone width: header shown and wrapped, no sideways scroll (`step-header-phone.png`). **E0** no page errors.

## Walk-through (both layouts)
See below.
