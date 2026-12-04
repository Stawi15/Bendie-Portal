# 050: Pilot decisions (developer: "proceed with your recommended decisions", 2026-12-04)

1. **Vehicles with trip history (045).** Keep the rule (history is preserved), but make the message accurate:
   - passengers still on board: "Unassign the N passengers on this vehicle first";
   - history only: "This vehicle has trip history, so it’s kept… Set its status to show it’s not in use instead."

   The old "Unassign all passengers first" was a dead end once nobody was left. `src/lib/planner/vehicleMessages.ts` (tested).
2. **Library and Activity for org admins (047c #3).** No database change for now. In Studio 2.0, non-Stawi users get an honest note ("The Library is managed by Stawi for now" / "Organisation activity is kept by Stawi for now") instead of an empty page, and the failing Upload is hidden. Opening either to org admins is a database change, added to the stage 2 checklist, to do if the pilot client needs it.
3. **Planner test data (ZZ041 passengers, ZZ045 movement).** Kept as permanent test fixtures; the checks reuse them. Nothing deleted.
