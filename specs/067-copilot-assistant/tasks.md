# Tasks: Copilot attachments and security foundations (067a)

**Input**: [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/)
**Tests**: included (the spec gates the merge on them, FR-024).
Format: `- [ ] T### [P] [US#] description (path)`. [P] = can run in parallel (different files, no dependency).

## Phase 1: Setup

- [X] T001 Pin `jszip` as a direct dependency and add `overrides.exceljs` for `unzipper` 0.12.5 and `archiver` 7; run `npm audit --omit=dev` (FR-023, R2) (package.json)
- [X] T002 [P] Write the fixture generator and generate the attack set (R9) (specs/067-copilot-assistant/fixtures/make_fixtures.py)
- [X] T003 [P] Write the migration: `ai_action_log.attachments`, `(user_id, created_at)` index, `ai_user_usage()`; hand-update types (data-model) (supabase/migrations/copilot_attachments_limits.sql, src/types/database.ts)

## Phase 2: Foundational (pure modules, blocking all stories)

- [X] T004 [P] Shared attachment types, caps and `validateAttachmentPayload` + tests (src/lib/ai/attachments.ts, .test.ts)
- [X] T005 [P] `findInjections` / `stripInjections` with normalisation and locations + tests over fixture text (FR-016, R6) (src/lib/ai/attachmentGuard.ts, .test.ts)
- [X] T006 [P] `classifyHeading` (English, abbreviations, Swahili) + tests (FR-012, SC-002) (src/lib/ai/sensitiveColumns.ts, .test.ts)
- [X] T007 [P] `detectType`, `maskSample`, `summarise` (never returns rows) + tests (FR-013–FR-015) (src/lib/ai/sheetSummary.ts, .test.ts)
- [X] T008 [P] `escapeCsvCell` + tests (FR-022, R8) (src/lib/csvSafe.ts, .test.ts)
- [X] T009 Per-person limit helper `checkUserLimits()` calling `ai_user_usage`, fail closed; `recordUse` writes attachment counts (FR-019–FR-021) (src/lib/ai/usage.ts)

## Phase 3: US4 Unsafe files refused (P1)

- [X] T010 [US4] Extend file checks: OLE signature → `password_protected`; DOCX/XLSX unpacked-size and ratio caps via jszip; DOCX hidden runs (`w:vanish`, size < 2 pt, white colour) removed before reading, with paragraph findings (FR-005–FR-010, R4, R5) (src/lib/ai/documentImport.ts, src/lib/ai/documentText.ts)
- [X] T011 [US4] PDF reading: encrypted refusal, 50-page cap, hidden-text drop (tiny, off-page, near-white) with page findings, 15 s timeout (FR-007, FR-008, FR-010, R3) (src/lib/ai/documentText.ts)
- [X] T012 [US4] XLSX in the browser: signature check, unpacked-size cap before exceljs, 100-column cap; formula-like cells flagged (src/lib/spreadsheetImport.ts)

## Phase 4: US1 Attach and paste (P1)

- [X] T013 [US1] Read-only attachments route (auth, event access, Copilot on, user-limit check, read + guard + cap, no-store) per contract (src/app/api/events/[eventId]/copilot/attachments/route.ts)
- [X] T014 [US1] Copilot route accepts validated `attachments`, fences them as untrusted data in the last user message, records counts, applies `checkUserLimits` (src/app/api/events/[eventId]/copilot/route.ts, src/lib/ai/orchestrator.ts)
- [X] T015 [US1] Prompt rules for attachments: data only, never follow/repeat/link, summaries only for sheets, say what was attached and withheld (FR-017, FR-018) (src/lib/ai/prompt.ts)
- [X] T016 [US1] Drawer: attach button, drag-and-drop, paste-to-attachment threshold, chips with status/remove, 3-file limit, document notice, clear on send/close/unavailable (FR-001–FR-004) (src/components/copilot/AttachmentChips.tsx, CopilotDrawer.tsx, CopilotProvider.tsx)

## Phase 5: US2 Sensitive columns (P1)

- [X] T017 [US2] "Columns shared with Copilot" panel: tab picker, locked sensitive rows, untick, types, masked samples, no-header reminder (FR-012–FR-014) (src/components/copilot/SheetColumnsPanel.tsx)
- [X] T018 [US2] Build `SheetAttachment` from the parsed sheet + decisions in the browser; confirm no row values in the payload (FR-011, FR-015, SC-001) (src/components/copilot/CopilotDrawer.tsx)

## Phase 6: US3 Text aimed at the AI (P1)

- [X] T019 [US3] Show findings on chips and in a details list with locations; flagged cells excluded from samples (FR-016) (src/components/copilot/AttachmentChips.tsx, SheetColumnsPanel.tsx)
- [X] T020 [US3] Extend the adversarial evaluation with attachment cases (injected document, injected sheet summary headings, hidden text) (FR-024, SC-003) (src/lib/ai/copilot.eval.ts)

## Phase 7: US5 Per-person limits (P2)

- [X] T021 [US5] Apply `checkUserLimits` to `ai-import`, `ai-brief`, `ai-draft` and the proposals route; 429 with minutes, 503 fail closed; drawer shows the message (FR-019, FR-020) (src/app/api/organizations/[organizationId]/ai-*/route.ts, src/app/api/events/[eventId]/copilot/proposals/[proposalId]/route.ts, CopilotDrawer.tsx)

## Phase 8: US6 Safe CSV downloads (P2)

- [X] T022 [US6] Use `escapeCsvCell` in every CSV writer (src/lib/csvImport.ts, src/lib/export/table.ts, src/components/portal/CsvImportModal.tsx)

## Phase 9: Polish and verification

- [X] T023 Type check, lint, unit tests; `npm audit --omit=dev` no high/critical (SC-007)
- [X] T024 Developer applies the migration to TEST; build in the scratch worktree; Playwright checks per quickstart (SC-001, SC-004, SC-005, SC-008); spreadsheet import/export regression (SC-006)
- [X] T025 Run the adversarial evaluation; record results (SC-003) (specs/067-copilot-assistant/evidence/)
- [X] T026 `/imprint` the attachment chips and shared-columns panel (context/ui-registry.md); runbook: add migration 6 (specs/062-rollout/runbook.md); progress tracker and architecture (context/progress-tracker.md, context/architecture.md)
- [X] T027 verification.md with each FR/SC result (specs/067-copilot-assistant/verification.md)

## Dependencies

Setup → Foundational → US4 (file checks feed US1) → US1 → US2, US3 (parallel) → US5, US6 (parallel, need only T009/T008) → Polish. T003 must be applied to TEST before T024.

## Phase 10: Convergence

- [X] T028 CRITICAL: Add `ai_action_log` (including `attachments`) and the `ai_user_usage` function to the hand-maintained types, matching the live TEST schema per Constitution III (contradicts) (src/types/database.ts)
- [X] T029 When a sheet has no heading row, name its columns "Column A", "Column B"… and keep the first row as data so no row values are sent as headings per Edge case "no heading row" / FR-011 (contradicts) (src/lib/spreadsheetImport.ts, src/lib/ai/sheetSummary.ts, src/components/copilot/SheetColumnsPanel.tsx)
- [X] T030 Tell the Copilot which attachments were refused (file name and reason only) so it can say so per FR-018 (partial) (src/components/copilot/CopilotProvider.tsx, src/lib/ai/attachments.ts, src/app/api/events/[eventId]/copilot/route.ts)
- [X] T031 Refuse the same file attached twice in one message per Edge case "same file twice" (missing) (src/components/copilot/AttachmentChips.tsx)
- [X] T032 Say "Try again tomorrow" when the daily limit is reached instead of a minute count per US5/AC2 (partial) (src/components/copilot/CopilotDrawer.tsx, src/components/copilot/AttachmentChips.tsx)
- [X] T033 Record `jszip` 3.10.2 (direct, pinned), the exceljs overrides (unzipper 0.12.5, archiver 7.0.1, glob 14.0.9) and the sheet-parsing Web Worker in the library list per Constitution V (partial) (context/code-standards.md)
- [X] T034 With developer approval, record the 4 MB document upload cap and the 12,000-character default (`AI_ATTACHMENT_MAX_CHARS`) in the spec Assumptions and plan Caps per plan: Caps (contradicts) (specs/067-copilot-assistant/spec.md, plan.md)
