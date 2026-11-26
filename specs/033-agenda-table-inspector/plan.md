# Implementation Plan: Agenda Table and Inspector

**Branch**: `033-agenda-table-inspector` | **Date**: 2026-11-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/033-agenda-table-inspector/spec.md`

**Note**: Templates copied by hand (no PowerShell on this Mac). Architect blueprint confirmed by the developer 2026-11-26. Builds on the 031 list-editing contract (`specs/031-speakers-table-inspector/contracts/list-editing-contract.md`).

## Summary

Move Agenda to the Studio 2.0 list pattern, reusing the 031 pieces:

- **`src/lib/agenda.ts`:** the single home for agenda reads and writes and their rules, taking the Supabase client as an argument, the same as `speakers.ts`. It includes:
  - types and constants;
  - local-time helpers;
  - validation;
  - `listAgenda`;
  - `saveSession` (session, then speaker links, then `save_breakout_rooms`, the same sequence and messages as today);
  - `deleteSession`;
  - the import parser, refiner and importer, moved as they are;
  - search, filter, sort and day groups;
  - `findConflicts`, which is pure and deterministic.
- **v1:** today's page moves to `AgendaPageV1`. Only its data calls and helpers change (they now come from `agenda.ts`), so it renders exactly the same.
- **v2:** `AgendaPageV2` has day chips (with "All days"), a `DataTable` (time, session, location, speakers, conflicts) and filters (type, format, has a conflict). It also has the `SessionInspector` in `RightPanel.Portal` and keeps `?session=` in the address.
- **`SessionInspector`:**
  - the form fields use react-hook-form with `resolverFrom(validateSessionForm)`;
  - the speakers and rooms are controlled state, and the unsaved-changes guard counts them as changes;
  - "Save & add another";
  - read-only mode;
  - a conflicts section that is worked out live from the unsaved values;
  - a room summary;
  - "Edit rooms", which opens `BreakoutRoomsEditor` in a modal that is portalled to `document.body`;
  - "Manage people", which opens `BreakoutAssignmentsModal`.
- **`useRecordParam`:** extracted from `SpeakersPageV2`. It is the address and history logic for opening, switching, closing, deep-linking and the guarded Back. The second caller justifies a shared hook (constitution II). Speakers v2 switches to it with no change in behaviour.
- **The route:** `agenda/page.tsx` becomes a thin switch by layout.

## Technical Context

**Language/Version**: TypeScript, Next.js 15.5 App Router, React 19, Tailwind 3.4 (029 tokens, 030 shell).

**Primary Dependencies**: all existing:
- `@tanstack/react-table` 9.3.1 (through `DataTable`);
- `react-hook-form` 7.82;
- `CsvImportModal`;
- `BreakoutRoomsEditor`;
- `BreakoutAssignmentsModal`;
- `src/lib/breakoutRooms.ts`.

No new packages.

**Storage**: Supabase (Bendie), with no schema, RLS or function change.
- Tables: `agenda_sessions`, `agenda_session_speakers`, `agenda_breakout_rooms`, `agenda_breakout_room_items`, `agenda_breakout_assignments`, plus `event_members` (attendee ids) and `facilitators`.
- Functions: `save_breakout_rooms` and the permission helpers `is_event_org_admin` and `is_event_host_or_organizer`.
- v2 adds one read: `events.starts_at, ends_at`.

**Testing**:
- vitest for `agenda.ts`:
  - validation;
  - the room-form checks;
  - Save & add another defaults;
  - search, filter and sort;
  - day groups;
  - `findConflicts` (overlaps, touching sessions, empty locations, case and spaces, lead and linked speakers, outside dates, an event without dates, invalid times);
  - the CSV parse and refine, ported from page behaviour;
  - a stub-client test that the `saveSession` call order and payloads match today's.
- tsc, lint and build.
- Walk-through in v1 (no change) and v2.
- A browser script for v2 on the test data (quickstart).
- The Speakers smoke test again, because `useRecordParam` moves.

**Target Platform**: Desktop and mobile browsers. Breakpoints: `shellwide` at 1280 px and above, list mode below 768 px.

**Project Type**: A single Next.js web app.

**Performance Goals**:
- Page load makes the same six reads as today, plus the event dates in v2.
- Conflicts are worked out on the client: sessions are bucketed by day, then sorted and swept by location and by speaker, which handles hundreds of sessions instantly.
- Opening a session makes one small read (`agenda_session_speakers` with roles), as today.

**Constraints**:
- v1 renders exactly the same (SC-002).
- Every rule exists once (SC-009).
- Times stay in browser local time.
- Breakout rooms only ever go through `save_breakout_rooms`, never `agenda_sessions.breakout_rooms` (doc 16 rule 2).

**Scale/Scope**:
- about 6 new files (lib and test, `useRecordParam`, `AgendaPageV1`, `AgendaPageV2`, `SessionInspector` and `RoomsDialog`);
- 3 changed (the route, `SpeakersPageV2`, `RightPanel` Escape guard);
- doc updates.

## Constitution Check

*GATE: before Phase 0, re-checked after Phase 1.* Constitution **v2.0.0**.

| Principle | Check | Result |
|---|---|---|
| I Brownfield | v1 page moved with only its data calls and helpers swapped; import, breakouts and the Planner push untouched; doc 16 row 22 parity checklist | ✅ |
| II Architecture | `agenda.ts` domain module, client passed in, under RLS; `useRecordParam` shared because a second caller exists; no service role, no new routes | ✅ |
| III DB safety | No schema, RLS or type change | ✅ N/A |
| IV Security | No secrets; the address holds only a session id; permissions unchanged and fail closed | ✅ |
| V UI consistency | Inspector replaces `FormModal` for session editing (ui-rules from 031); 029 tokens; `StatusBadge.Warning` for conflicts (icon and text); the only raw colours are session accent data (`accent_color` and the type fallback accents already in use) | ✅ |
| VI Scope | No Timeline, drag, Planner status, AI, readiness or time-zone change | ✅ |
| VII Docs | `ui-registry.md` (/imprint: SessionInspector, conflict badge, day chips), `progress-tracker.md`, 031 contract addendum (`useRecordParam`) | ✅ |
| VIII Verification | tsc, lint, build, unit tests, walk-through ×2, v2 browser script, Speakers re-smoke; `/review` | ✅ planned |
| IX Spec Kit + JSM | architect → specify → plan → tasks → analyze → implement → imprint → review → converge | ✅ |

**Gate: PASS.** Post-design re-check: **PASS**. The `RightPanel.Portal` Escape change only adds a check: it skips while another modal dialog is open.

## Project Structure

### Documentation (this feature)

```text
specs/033-agenda-table-inspector/
├── plan.md · research.md · data-model.md · quickstart.md
├── contracts/agenda-contract.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/lib/agenda.ts (+ agenda.test.ts)                 # domain module + pure rules + findConflicts
src/components/data/useRecordParam.ts                # ?<param>=<id>|new address/history logic (from SpeakersPageV2)
src/components/agenda/AgendaPageV1.tsx               # today's page, data calls → agenda.ts
src/components/agenda/AgendaPageV2.tsx               # day chips + DataTable + filters + inspector + import
src/components/entities/SessionInspector.tsx         # form, speakers, format/rooms summary, conflicts, save/delete, read-only
src/components/entities/RoomsDialog.tsx              # FormModal (portalled to body) wrapping BreakoutRoomsEditor; Done/Cancel
src/app/portal/events/[eventId]/agenda/page.tsx      # thin switch by layout
src/components/speakers/SpeakersPageV2.tsx           # uses useRecordParam (no behaviour change)
src/components/shell/RightPanel.tsx                  # Portal Escape: also skip while a modal dialog is open
```

**Structure Decision**: Same split as 031. Page components go in `src/components/agenda/`, the record inspector in `entities/` and the shared hook in `data/`.

## Complexity Tracking

| Deviation | Why needed | Simpler alternative rejected because |
|---|---|---|
| Rooms edited in a modal opened from the inspector | `BreakoutRoomsEditor` lays itself out by viewport width, so in the 400 px panel it would be cramped | Rewriting the editor for container widths would change the v1 room editor too (FR-001) |
| The modal is portalled to `document.body` and the Portal's Escape skips while it is open | The sheet's transform would trap a fixed-position modal inside it, and Escape would close the panel and the modal together | Rendering the modal inside the panel breaks both on screens below 1280 px |
| Unsaved-changes tracking combines react-hook-form state with speaker and room snapshots | Speakers and rooms are lists edited by existing controlled components | Moving them into react-hook-form field arrays would mean rewriting `BreakoutRoomsEditor` |
