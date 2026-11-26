# Research: Agenda Table and Inspector (033)

## R1: Conflict rules (doc 30 validator, the deterministic subset)

**Decision:** `findConflicts(sessions, event)` returns `Map<sessionId, Conflict[]>`. Each `Conflict` is one of:
- `{ kind: 'location', otherId, location }`;
- `{ kind: 'speaker', otherId, speakerId }`;
- `{ kind: 'outside_dates' }`.

The rules:
- **Overlap:** `a.start < b.end && b.start < a.end`. Touching sessions, where one ends exactly as the next starts, don't overlap.
- **Location:** compared as `trim().toLowerCase()`; an empty location is never compared.
- **Speakers:** a session's speakers are the union of its lead speaker and its linked speakers.
- **Outside dates:** the session starts before the local start of the event's first day, or ends after the local end of its last day. "End date counts as the whole day" is the rule `isEventRunning` already uses (032). The check is skipped when either event date is missing.
- **Invalid sessions:** a session whose times won't parse, or whose end isn't after its start, is skipped.
- **Cost:** sorting by start time and sweeping gives O(n log n + k).

**Rationale:** these are the checks doc 19 J3 names. They are the part of doc 30's validator that needs no configuration (it also lists breaks and time-zone sanity). They are pure, so Timeline, readiness (`programme.overlaps`) and AI drafting can reuse them.

**Alternatives:** blocking saves (rejected: parallel tracks and intentional overlaps are legitimate); comparing breakout room locations (deferred: rooms have their own location, which doc 30 scopes later).

## R2: Inspector conflicts for unsaved values

**Decision:** the inspector builds a draft session from the current form, speakers and times. It calls `findConflicts` over the stored sessions, with the draft replacing the stored version (or added, for a new session), and shows the conflicts for the draft only.

## R3: Address and history logic shared (`useRecordParam`)

**Decision:** extract the logic from `SpeakersPageV2` into `useRecordParam(param)`. It covers the deep-link history swap, Back with unsaved changes, switching records with `replace`, `leave()`, `close()`, `notFound()` and `showSaved(id)`. It returns `{ openId, open(id), close(), leave(), replaceWith(id), clearUnknown() }`.

**Rationale:** Agenda needs exactly the same rules. Copying 80 lines would mean two copies of fragile history code.

**Risk:** a regression on Speakers. **Mitigation:** re-run the 031 smoke and deep-link checks.

## R4: Rooms editor in the inspector

**Decision:** the inspector shows a summary: the placement mode, then each room with its capacity and headcount.
- **"Edit rooms"** opens `RoomsDialog`. That is a `FormModal`, portalled to `document.body`, containing today's `BreakoutRoomsEditor` working on a copy of the rooms and mode. "Done" copies the changes back into the inspector state (which marks it dirty); "Cancel" drops them.
- **Rules kept:**
  - switching to breakout seeds one room;
  - switching to regular with rooms asks first, with the count of people who would be unassigned (`handleFormatChange`);
  - the at-least-one-room check and `validateRoomForms` run on save.
- **Escape:** `RightPanel.Portal`'s Escape handler also returns early while a `[role="dialog"][aria-modal="true"]` exists outside the panel. FormModal and `BreakoutAssignmentsModal` dialogs are checked to carry that attribute during implementation; it is added if missing.

## R5: Save sequence

**Decision:** `saveSession` keeps today's order and messages. It returns `{ ok: true, sessionId, removedPeople }` or `{ ok: false, stage: 'session' | 'rooms', message, sessionId? }`. Speaker-link errors are reported through an `onWarning` callback, as today's toasts are. When the rooms fail on a new session, the caller reloads it and its speaker links so a retry updates rather than duplicates. This is today's behaviour, moved into the module: `reloadSessionForRetry`.

## R6: Days and default order

**Decision:**
- The day state is `'all' | dateKey`. It defaults to the first day that matches the search, as `effectiveDate` does today.
- Opening `?session=` sets the day to that session's day.
- The data is passed to `DataTable` already sorted by start time, then title, so "no sort" equals time order. The Time column is also sortable.
- In All days mode the Time cell shows the day label too.

## R7: Event dates

**Decision:** v2 reads `events.starts_at, ends_at` once (`getEventDates`). A failure just skips the outside-dates check, with no error shown.
