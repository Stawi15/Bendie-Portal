# Tasks: Read a document into an import (055)

- [X] T001 [P] `src/lib/ai/documentImport.ts` + `documentImport.test.ts` (FR-004, FR-005, FR-006, file checks FR-002)
- [X] T002 `src/lib/ai/documentText.ts`: PDF/DOCX/TXT text, no-text and cap (FR-002, FR-003)
- [X] T003 Chain `maxTokens` option (provider.ts, chain.ts)
- [X] T004 Route `/api/organizations/[organizationId]/ai-import` GET/POST with gate, limit, record (FR-001, FR-003, FR-008)
- [X] T005 `useDocumentImportAvailable` hook
- [X] T006 Import window: "Read a document" source, notice, reading state, errors (FR-001, FR-002, FR-009, US2)
- [X] T007 Import window preview: banner, source column, "Check" chips (FR-006, FR-007, US1)
- [X] T008 Synthetic test documents (programme PDF, speakers DOCX with a planted instruction, scanned-style PDF)
- [X] T009 tsc, lint, unit tests, build (worktree)
- [ ] T010 Browser checks (SC-001–SC-003) and walk-through both layouts (SC-004); verification.md; registry
