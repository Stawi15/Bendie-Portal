# Verification: 049a Per-organisation switch

## Database (test project only)
- The developer applied `supabase/migrations/studio2_organization_pilot.sql` to the **test** project (2026-12-04). My own attempts through the tool were declined.
- **Checked:**
  - RLS is on, with the policies `organization_studio2_select` (SELECT) and `organization_studio2_write_admin` (ALL);
  - the stamp trigger exists;
  - the columns are `organization_id, enabled, changed_at, changed_by`.
- The stamp recorded the platform admin who changed it.
- **Production:** not applied; the developer does this when the pilot reaches a client.

## Static (2026-12-04)
- tsc and lint clean; vitest 285 (+2 in `src/lib/studio2Rules.test.ts`); `next build` passes (worktree).

## Browser (`evidence/checks-049a.json`): 15/15
- **Platform admin:**
  - the organisation page has the "Studio 2.0 pilot" switch, starting Off;
  - they use Studio 2.0 even with it off;
  - turning it on shows On and when it changed.
- **Switch off (org admin):**
  - with Studio 2.0 saved in their browser, they're moved back to the current layout;
  - no "Try the new layout";
  - a `?shell=v2` link doesn't switch them;
  - no invitation;
  - a direct write to the table with their own sign-in is refused by the database.
- **Switch on:**
  - the current layout shows the invitation ("Studio 2.0 is ready for Studio Test Org…");
  - "Try the new layout" is in the account menu;
  - "Try Studio 2.0" switches layout, and "Back to the current layout" is offered;
  - after going back, the invitation doesn't return;
  - event staff keep Studio 2.0.
- No page errors.

Test-script notes:
- The first run left the switch on, so the second run's "turn on" click turned it off. The script now starts from off.
- Closing the account menu by clicking at a fixed point could land on a sidebar link; it now clicks the menu's backdrop.

**Pilot stage 1:** Studio Test Org is left **on** in the test project (`enabled = true`).

## Walk-through (~6 min per layout), against 048d
- **Current layout:** two pages with an existing 406 console message; no other differences.
- **Studio 2.0, first run:** the greeting's time of day, plus 4 single-page timeouts (one per role, on different pages). The server log showed 6 "fetch failed": the server lost its connection to the test database. Opening those pages directly as each role loaded them normally in 1.5–2.5 s.
- **Studio 2.0, rerun:** no differences apart from the greeting, and no new "fetch failed". So the timeouts were a network blip, not 049a.
