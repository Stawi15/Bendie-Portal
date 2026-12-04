# Tasks: Copilot foundation (054)

## Phase 1: Database
- [X] T001 Write `supabase/migrations/ai_copilot_foundation.sql` (organization_ai, ai_action_log, ai_org_usage) per plan; developer applies it to TEST (FR-004, FR-006, FR-007)

## Phase 2: Provider chain and limits (US1, US3)
- [X] T002 [P] `src/lib/ai/chain.ts`: provider list type, `shouldFallBack(status|error)`, `requestBody(provider, …)`, `monthStartUtc/dayStartUtc`, `overLimit` + unit tests `chain.test.ts` (FR-001, FR-002, FR-003, FR-008)
- [X] T003 `src/lib/ai/config.ts`: providers from settings, limits, `copilotConfigured()`; remove `AI_ALLOWED_ORGS` (FR-001, FR-005)
- [X] T004 `src/lib/ai/provider.ts`: `createChain` over the providers (FR-002, FR-003)
- [X] T005 `src/lib/ai/orchestrator.ts`: use the chain; return meta for the record
- [X] T006 `src/lib/ai/usage.ts`: switch read, usage read, record insert (FR-005, FR-006, FR-008)
- [X] T007 Route `/api/events/[eventId]/copilot`: gate by switch, limit check (fail closed), last-resort allowance, one record per question (FR-005, FR-006, FR-008, US3)

## Phase 3: UI (US2, FR-011)
- [X] T008 Drawer: `limit` message distinct from busy/unavailable
- [X] T009 [P] Extract `src/components/form/OrgSwitch.tsx` from `Studio2PilotCard` (no behaviour change)
- [X] T010 `GET /api/organizations/[organizationId]/copilot` (platform admins): limit, daily allowance, provider names
- [X] T011 `src/components/copilot/CopilotOrgCard.tsx` on the organisation admin page (FR-009)

## Phase 4: Evaluation (US4)
- [X] T012 `copilot.eval.ts`: `EVAL_PROVIDER`, per-provider output, adversarial set (FR-010)
- [X] T013 Run the evaluation on Groq and Gemini (small size); OpenAI when it has credit (SC-005)

## Phase 5: Verification
- [X] T014 tsc, lint, unit tests, build (worktree)
- [X] T015 Browser checks: switch on/off (SC-002), member can't change it, record per question with no text (SC-003), forced Groq failure → Gemini answers (SC-001), tiny limit → refused without a provider call (SC-004), unavailable message, admin card states; walk-through both layouts
- [X] T016 `verification.md`, registry (`/imprint`), session-guide note for the pilot
