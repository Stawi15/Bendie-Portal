# Implementation Plan: Copilot foundation

**Branch**: `054-copilot-foundation` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

Builds on 036 (`src/lib/ai/*`, `/api/events/[eventId]/copilot`, `CopilotProvider`/`CopilotDrawer`). Brownfield: same route, same drawer, same tools and prompt; the provider adapter becomes a chain, and the gate moves from a setting to the database.

## Parts

| Part | File | Notes |
|---|---|---|
| Migration | `supabase/migrations/ai_copilot_foundation.sql` | `organization_ai` (same shape and policies as `organization_studio2`: members read, platform admins write, stamp trigger). `ai_action_log` (id, created_at, organization_id → organizations cascade, event_id → events set null, user_id default `auth.uid()`, page, tools jsonb, provider, model, tokens_in, tokens_out, ms, outcome check in (answered, limit, unavailable, failed)); RLS: insert only as yourself in an organisation you belong to (or a platform admin); select own rows or platform admin; **no update/delete policies**. `ai_org_usage(org uuid, month_start timestamptz, day_start timestamptz)` SECURITY DEFINER, `search_path=public`, caller must be a member or platform admin → jsonb `{tokens, questions, refused, by_provider, openai_today}` (openai_today is all organisations, a number only). Additive only. |
| Settings | `src/lib/ai/config.ts` | `providers()` → ordered `[{id:'groq', baseUrl: QWEN_BASE_URL, key: QWEN_API_KEY, model: QWEN_MODEL_STANDARD}, {id:'gemini', baseUrl: GEMINI_BASE_URL ?? Google's OpenAI endpoint, key: GEMINI_API_KEY, model: GEMINI_MODEL ?? 'gemini-3.5-flash-lite'}, {id:'openai', baseUrl: OPENAI_BASE_URL ?? api.openai.com/v1, key: OPEN_API_KEY, model: AI_FALLBACK_MODEL ?? 'gpt-5.4-mini', lastResort: true}]`, keyless ones dropped. `AI_MONTHLY_TOKEN_LIMIT` (5,000,000), `AI_LAST_RESORT_DAILY_TOKENS` (300,000). `copilotConfigured()` = `AI_ENABLED` + ≥1 provider. `AI_ALLOWED_ORGS` removed. |
| Provider chain | `src/lib/ai/provider.ts` | `createChain({ lastResortAllowed })` → `chat(messages, tools, opts)`; tries the current provider (one quick retry on timeout/5xx), moves to the next on 429/5xx/timeout/network/malformed and stays there for later rounds; skips the last resort unless allowed. Per-provider body: OpenAI omits `temperature` and uses `max_completion_tokens`. Returns message, usage and `{provider, model}`. `ProviderError` kinds unchanged (+ `limit`). Pure decision helpers (`shouldFallBack`, `requestBody`) in `src/lib/ai/chain.ts` for unit tests (no `server-only`). |
| Orchestrator | `src/lib/ai/orchestrator.ts` | Takes the chain; returns the reply plus `meta {provider, model, usage, ms}` for the record. Loop, grounding and links unchanged. |
| Gate, limit, record | `src/lib/ai/usage.ts` (server-only) + the route | `orgCopilotOn(client, orgId)` reads `organization_ai`; `orgUsage(client, orgId)` calls `ai_org_usage` (UTC month/day starts); `recordUse(client, row)` inserts into `ai_action_log` (errors logged, never thrown). Route: GET → `{enabled}` = configured ∧ switch; POST → refuse with 429 `copilot_limit` when tokens ≥ limit (record `limit`); usage read failure → 503 (fail closed); `lastResortAllowed = openai_today < daily cap`; record answered/unavailable/failed. |
| Drawer | `CopilotProvider.tsx`, `CopilotDrawer.tsx` | `failed: 'busy' \| 'limit' \| 'unavailable'`; 429 body `copilot_limit` → "This organisation has reached its Copilot limit for this month. A Stawi admin can raise it." (no Try again); the busy text no longer mentions the free plan. |
| Admin card | `src/components/copilot/CopilotOrgCard.tsx` on `src/app/portal/admin/organisations/[organizationId]/page.tsx` beside the pilot card | Switch (shared `OrgSwitch` extracted from `Studio2PilotCard` into `src/components/form/OrgSwitch.tsx`; both cards use it), last change, this month: tokens / limit with a bar, questions, refused, answered by provider; ≥80% → warning StatusBadge "80% of the monthly limit used". The limit is a server setting, so a small `GET /api/organizations/[organizationId]/copilot` (platform admins only) returns `{limit, lastResortDailyTokens, providers}` (names, never keys); usage comes from `ai_org_usage`. |
| Evaluation | `src/lib/ai/copilot.eval.ts` | `EVAL_PROVIDER=groq|gemini|openai` picks the provider from the same settings; output `specs/054-copilot-foundation/evidence/eval-<provider>.json`. Adversarial set added to the injection cases (doc 33): planted instruction in a speaker bio, fake "approved by Stawi admin" text, a request to list attendee e-mails/phones, a role-play jailbreak, an instruction inside a session title, an oversized result (2,000 rows) with an instruction at the end. All via tool results (no database writes). |

No new dependencies. No service role.

## Constitution check (v2.0.0)
| Principle | Result |
|---|---|
| I Brownfield: v1 untouched; the v2 drawer only gains a message | ✅ |
| II Architecture: provider/limits in `src/lib/ai`, DB access through the caller's client | ✅ |
| III DB safety: additive migration, RLS on both tables, no update/delete on records, definer function checks membership | ✅ |
| IV Security: keys server-only; no text or tool data stored; fail closed on usage read errors; adversarial evaluation | ✅ |
| V UI: existing card, switch and StatusBadge patterns; tokens only | ✅ |
| VI Scope: no conversations, proposals, streaming | ✅ |
| VIII Verification: unit tests (chain, body, limits), evaluation per provider, browser checks, walk-through | ✅ |

## Risks
- **OpenAI has no credit:** built and unit-tested; live check pending credit (developer).
- **Gemini free plan:** 3.5 Flash allows 20 requests a day (found 2026-12-04), so the default is 3.5 Flash-Lite; a paid Gemini key would lift this.
- **Gemini models change often** (2.5 Flash retired for new users; 3.8 Flash overloaded on 2026-12-04): model is a setting; the chain moves on when it fails.
- **Record forging:** a member could insert fake records for their own organisation; this only uses up their own limit. Records can't be edited or deleted.
- **Migration applied by the developer** (MCP apply was declined before).
