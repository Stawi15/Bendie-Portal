# Tasks: Copilot Prototype

- [ ] T001 `src/lib/ai/shared.ts` (types, history trimming, draft marker) + tests — FR-006, FR-011
- [ ] T002 `src/lib/ai/config.ts` + `provider.ts` (gate, OpenAI-compatible call, timeout, retry) — FR-007–FR-009
- [ ] T003 `src/lib/ai/tools.ts` (summary, readiness, speakers, agenda, clashes, find page; no contact data) + tests for the pure formatters — FR-002, FR-003, FR-005
- [ ] T004 `src/lib/ai/orchestrator.ts` (prompt, tool loop, links, logging) — FR-001, FR-004, FR-010
- [ ] T005 Route `api/events/[eventId]/copilot` (GET enabled, POST answer; auth, org gate, limits) — FR-007
- [ ] T006 UI: `CopilotProvider` in `EventWorkspaceV2`, `CopilotLauncher`, `CopilotDrawer` — FR-006, FR-011, FR-012
- [ ] T007 Evaluation (`copilot.eval.ts`, `vitest.eval.config.ts`, `npm run eval:copilot`) and a results report — FR-013, SC-001
- [ ] T008 Verify: tsc, lint, tests, build; browser demo checks on Summit (SC-002, SC-003); Copilot off → hidden (SC-004); walk-through v1/v2
- [ ] T009 Docs, /review, converge, merge to `redesign`
