# Tasks: Agenda Table and Inspector

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/agenda-contract.md. Tests: vitest for `agenda.ts`; browser checks on the test env (quickstart).

## Phase 1: Foundation

- [X] T001 `src/lib/agenda.ts` types, constants, local-time helpers, `leadSpeakerId`, `validateSessionForm`, `sessionToForm`, `formToPayload`, `nextSessionForm` (moved from `agenda/page.tsx`, same messages) — FR-009, FR-019
- [X] T002 `src/lib/agenda.ts` data functions: `listAgenda`, `getEventDates`, `listSessionSpeakerLinks`, `saveSession` (session → speaker links → `save_breakout_rooms`, today's order/messages), `reloadSessionForRetry`, `deleteSession` — FR-013, FR-019, FR-020
- [X] T003 `src/lib/agenda.ts` import: `AGENDA_CSV_COLUMNS/SAMPLES`, `parseAgendaCsvRow`, `refineAgendaCsv`, `replaceSessionSpeakers`, `importAgendaAll` moved verbatim (speakers and sessions passed in) — FR-018
- [X] T004 `src/lib/agenda.ts` pure list rules: `matchesSessionSearch`, `applyAgendaFilters`, `dayGroups`, `effectiveDay`, `sessionSortValue`; `findConflicts` + `conflictText` (R1) — FR-003–FR-006, FR-014
- [X] T005 [P] `src/lib/agenda.test.ts`: validation, next-session defaults, search/filter/sort, day groups, conflicts (overlap, touching, empty/case/space location, lead + linked speakers, outside dates, no event dates, invalid times), CSV parse/refine, `saveSession` call order with a stub client
- [X] T006 [P] `src/components/data/useRecordParam.ts` extracted from `SpeakersPageV2`; `SpeakersPageV2` uses it (no behaviour change) — R3
- [X] T007 [P] `RightPanel.Portal` Escape skips while another `aria-modal` dialog is open; check `FormModal`/`BreakoutAssignmentsModal` mark themselves `role="dialog" aria-modal="true"` — R4

## Phase 2: v1 unchanged (US6)

- [X] T008 Move today's page to `src/components/agenda/AgendaPageV1.tsx`, data calls and helpers from `agenda.ts`, same markup; `agenda/page.tsx` becomes the layout switch — FR-001, FR-019

## Phase 3: v2 table (US1, US4 rows)

- [X] T009 `src/components/agenda/AgendaPageV2.tsx`: load (`listAgenda` + `getEventDates`), permissions (today's rule, fail closed), header actions, day chips + All days, DataTable columns (time/day, session with type and breakout badges, location or room count, speakers, conflicts), list mode item, filters (type, format, has a conflict), reset, empty/no-match/loading/error states, Manage people row action, import dialog — FR-002–FR-007, FR-011, FR-015, FR-018, FR-022

## Phase 4: Inspector (US2, US3, US4, US5)

- [X] T010 `src/components/entities/SessionInspector.tsx`: form fields (react-hook-form + `resolverFrom`), More options, speakers panel (add/remove/reorder/role), format radio with today's confirm, room summary, read-only mode, conflicts for the unsaved values, save / Save & add another / cancel / delete, partial-failure handling, `useDirtyGuard` over form + speakers + rooms — FR-008–FR-013, FR-015, FR-016
- [X] T011 `src/components/entities/RoomsDialog.tsx`: FormModal portalled to `document.body` wrapping `BreakoutRoomsEditor` on a working copy; Done / Cancel — FR-010
- [X] T012 Wire the inspector in `AgendaPageV2` with `useRecordParam('session')`: open on the session's day, not-found message, new → saved id, delete closes first, Manage people from the inspector — FR-016, FR-017

## Phase 5: Verify and finish

- [X] T013 tsc, lint, vitest, build
- [X] T014 Walk-through v1 (no change) and v2 (same access); Speakers v2 re-smoke
- [X] T015 v2 browser checks (quickstart 1–12) at 1440/1024/390 and keyboard; restore test data — SC-001, SC-003–SC-008
- [X] T016 Docs: `context/ui-registry.md` (/imprint), `context/progress-tracker.md`, 031 contract addendum for `useRecordParam`; `verification.md`
- [ ] T017 `/review`, `/speckit-converge`, merge to `redesign`
