# Quickstart: verify 033

**Prerequisites:**
- dev server on the `redesign`-based branch, against the Bendie **test** env;
- the logins in `.env.test.local` (never printed);
- the Summit event `5e5e0000-0000-4000-8000-0000000000e1`.

## Static

`npx tsc --noEmit` · `npm run lint` · `npx vitest run` · `npm run build`

## v1: no change

Run the walk-through (`docs/bendie-revamp/tools/walkthrough.py`, `STUDIO_SHELL=v1`). The Agenda access results must be identical, and the screenshots may differ only in data. Check by hand: Add session, Save & add another, a breakout with rooms, Manage people, import.

## v2 browser checks (scratch script; seeds test sessions, then removes them)

1. Day chips, All days, search, sorting by each column, each filter, Reset, no-match state.
2. Open a session: the table stays visible at 1440. Edit the title and save; the row updates.
3. Validation messages (title, times, end before start).
4. Add a session, then Save & add another: the next session starts at the previous end, with the same length, type and location.
5. Speakers: add two, reorder, change a role, save. The lead speaker on the row is the first one.
6. Breakouts:
   - switch to breakout and add two rooms in Edit rooms;
   - Done, then save;
   - the summary shows both rooms;
   - Escape in the room dialog closes only the dialog;
   - switching back to regular asks first.
7. Manage people opens for an organiser. Staff see a read-only inspector.
8. Conflicts:
   - two sessions, same location ("Main Hall" and " main hall "), overlapping: both rows flagged;
   - a speaker on two overlapping sessions: flagged;
   - a session after the event's end: flagged;
   - touching sessions and empty locations: not flagged;
   - a conflict shows live in the inspector before saving;
   - the "has a conflict" filter works.
9. Unsaved-changes guard: close, another row, Add, a sidebar link, Back, Escape, reload. Changes to speakers only and to rooms only both count.
10. `?session=<id>` deep link opens on the right day. Back closes it. An unknown id shows "That session couldn't be found".
11. Import the template: new sessions, an update to an existing one, a breakout with two rooms.
12. 390 px: list mode, no sideways scroll. Keyboard only: the focus is always visible.
13. Speakers v2 smoke test again (it now uses `useRecordParam`).

Then delete the seeded sessions so the test data is back as it was.
