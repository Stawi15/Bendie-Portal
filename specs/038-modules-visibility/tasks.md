# Tasks: 038 Modules, visibility and Event details

## Phase 1: Domain
- [X] T001 `src/lib/setup/modulesVisibility.ts`: mapping, app rules, statuses, initial state, `nextModuleList`, `describeChanges`, `buildVisibilityPatch` (FR-002, FR-003, FR-005, US1/AC3)
- [X] T002 `src/lib/setup/audiencePresets.ts`: presets, match, apply, effects (FR-006, US3)
- [X] T003 Tests `src/lib/setup/setup.test.ts` (T001, T002)

## Phase 2: Modules & visibility (US1, US2)
- [X] T004 `ModulesVisibilityPageV2`: status card with confirm, module groups (Studio toggle, app toggle or rule, readiness status, Open link), app-only items, change summary, Save, permission message, dirty guard, loading/error states
- [X] T005 Route `modules/page.tsx` (v2 page; v1 note)

## Phase 3: Event details (US3)
- [X] T006 Move today's Basics to `BasicsPageV1` (verbatim); route switch
- [X] T007 `EventDetailsPageV2`: three sections, presets with effects, In-house copy, own fields only, dirty guard, "Saved — next: App appearance"

## Phase 4: Journey (US4)
- [X] T008 v2 sidebar link to Modules & visibility; v2 stops mounting the dialog

## Phase 5: Verify
- [X] T009 tsc, lint, tests, build
- [X] T010 Browser checks (v2 pages, save, refusal, guard; v1 Basics and dialog unchanged), fast walk-through vs 037
- [ ] T011 Docs: verification.md, ui-registry, roadmap
