# Verification: 066 Delete events and organisations

Test environment, 2026-12-09; migration `event_org_bin.sql` applied by the developer (checks 4 / 4 / 11). Production build in a scratch worktree. Only throwaway data was deleted (a "ZZ066" event with a speaker, session and FAQ in Bendie Demo Org, and a "ZZ066 Org").

- Type-check and lint clean; unit tests 366/366 (new: bin messages, days left, delete wording incl. Planner).
- Browser and database (`evidence/checks-066.json`): **19/19**.
  - Delete: section shown to a platform admin (D1); confirm off until the name is typed (D2); event hidden and toast "is in the bin" (D3); Undo restores and opens it (D4); a binned event can't be opened (D5).
  - Bin: row with organisation, who, and "in 30 days" (B1); Restore (B2); Delete now removes the event and its speaker, session and FAQ (B3). Checked in the database afterwards: no leftover speaker, session, FAQ, audit rows or binned events.
  - Organisations: one with events can't be deleted and says why (O1); delete → hidden (O2) → in the bin (O3) → restore (O4) → delete for good (O5).
  - Ways in: Settings › Bin, Platform › Bin (N1); delete section in Studio 2.0 (N2) and the current layout (V1); no page errors (E1).
  - Rights: organisation admin can delete their own event, has Settings › Bin, no Delete now (R1); event staff see neither, and the database refuses their delete (R2).
- Screenshots: `delete-confirm.png`, `bin.png`.
- Runbook: migration 5 and a smoke-test line added to `specs/062-rollout/runbook.md`.
- Walk-through vs the 065 runs (same data): v1 and v2 each 252/252 pages load (200); console errors 69 vs 70. Differences are timing only (a page caught before/after its empty state; one fewer console error on a no-access page). The "hide deleted items" rules changed nothing for live data.
