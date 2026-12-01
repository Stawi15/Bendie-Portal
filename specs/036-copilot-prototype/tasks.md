# Tasks: Copilot Prototype

- [X] T001 `src/lib/ai/shared.ts` (types, history trimming, draft marker) + tests — FR-006, FR-011
- [X] T002 `src/lib/ai/config.ts` + `provider.ts` (gate, OpenAI-compatible call, timeout, retry) — FR-007–FR-009
- [X] T003 `src/lib/ai/tools.ts` (summary, readiness, speakers, agenda, clashes, find page; no contact data) + tests for the pure formatters — FR-002, FR-003, FR-005
- [X] T004 `src/lib/ai/orchestrator.ts` (prompt, tool loop, links, logging) — FR-001, FR-004, FR-010
- [X] T005 Route `api/events/[eventId]/copilot` (GET enabled, POST answer; auth, org gate, limits) — FR-007
- [X] T006 UI: `CopilotProvider` in `EventWorkspaceV2`, `CopilotLauncher`, `CopilotDrawer` — FR-006, FR-011, FR-012
- [X] T007 Evaluation (`copilot.eval.ts`, `vitest.eval.config.ts`, `npm run eval:copilot`) and a results report — FR-013, SC-001
- [X] T008 Verify: tsc, lint, tests, build; browser demo checks on Summit (SC-002, SC-003); Copilot off → hidden (SC-004); walk-through v1/v2
- [ ] T009 Docs, /review, converge, merge to `redesign`
