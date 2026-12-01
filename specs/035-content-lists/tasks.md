# Tasks: Content Lists in Studio 2.0

## Phase 1: Shared
- [X] T001 `src/lib/content/order.ts` (`reorderWithin`, `saveOrder`) + tests — FR-006, FR-007
- [X] T002 `components/form/Field.tsx` (extract from SpeakerInspector), `components/form/InspectorFooter.tsx`, `components/data/ReorderButtons.tsx`, `components/data/AllEventsBadge.tsx` — FR-004, FR-013

## Phase 2: FAQs (US1) — template
- [X] T003 `src/lib/content/faqs.ts` + tests; `FaqsPageV1` (verbatim, module calls); route switch — FR-001–FR-003
- [X] T004 `FaqsPageV2` + `FaqInspector` (sections, add to section, reorder within section) — FR-006–FR-008

## Phase 3: Expo (US3)
- [X] T005 `expo.ts` + tests; `ExpoPageV1`; route switch
- [X] T006 `ExpoPageV2` + `ExpoInspector` (filters, All events, asset picker, Save and add another, reorder) — FR-010, FR-013

## Phase 4: News (US2)
- [X] T007 `news.ts` + tests; `NewsPageV1`; route switch
- [X] T008 `NewsPageV2` + `NewsInspector` (featured toggle on row, filters, local time, Save and add another keeps themes) — FR-009, FR-013

## Phase 5: Emergency (US5)
- [X] T009 `emergency.ts` + tests; `EmergencyPageV1`; route switch
- [X] T010 `EmergencyPageV2`: contacts table + `EmergencyContactInspector` (type filter, reorder); safety images grid (add, caption, reorder, delete) — FR-012

## Phase 6: Info centre (US4)
- [X] T011 `infoCenter.ts` + tests (welcome message, `saveSupportContact` sequence); `WelcomeMessageCard` shared; `InfoCenterPageV1`; route switch
- [X] T012 `InfoCenterPageV2` + `SupportContactInspector` (groups, access-screen rules, reorder within group) — FR-011

## Phase 7: Verify and finish
- [X] T013 tsc, lint, vitest, build
- [X] T014 Browser checks per page in v2 (ZZ035 data, removed after); 390 px; read-only role
- [X] T015 Fast walk-through v1 + v2 vs the 034 reference
- [X] T016 Docs (ui-registry, progress tracker, verification); flag the v1 News time bug for `main`
- [ ] T017 /review, converge, merge to `redesign`
