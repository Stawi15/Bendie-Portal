# Implementation Plan: Copilot Prototype

**Branch**: `036-copilot-prototype` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

## Summary

| Part | File | Notes |
|---|---|---|
| Settings and gate | `src/lib/ai/config.ts` (server-only) | `AI_ENABLED`, `AI_ALLOWED_ORGS`, `QWEN_API_KEY`, `QWEN_BASE_URL` (default Groq), `QWEN_MODEL_STANDARD`/`_FAST`; `isCopilotEnabledFor(orgId)` |
| Provider adapter | `src/lib/ai/provider.ts` (server-only) | The only code that knows the provider: OpenAI-compatible `POST /chat/completions` with tools; 20 s timeout; one retry on timeout/5xx/429; returns message + usage |
| Tools | `src/lib/ai/tools.ts` (server-only) | Read tools over the caller's client, reusing `readiness/load` + `evaluate`, `agenda.findConflicts`, `EVENT_SECTIONS`. Results are compact JSON with no contact data. `find_page` and readiness return link objects |
| Prompt and loop | `src/lib/ai/orchestrator.ts` | System prompt (role, read-only, untrusted tool data, say when unknown, drafts labelled, no URLs); up to 4 tool rounds; collects links from tools; logs tools/latency/tokens |
| Pure helpers | `src/lib/ai/shared.ts` | Types shared with the browser (`CopilotMessage`, `CopilotReply`, `CopilotLink`), history trimming, draft detection; unit tested |
| Routes | `src/app/api/events/[eventId]/copilot/route.ts` | `GET` → `{ enabled }`; `POST { messages, page }` → `{ reply, links, tools }`. Auth (cookie session), event visible to caller, org allowed, body limits |
| UI | `src/components/copilot/{CopilotProvider,CopilotLauncher,CopilotDrawer}.tsx` | Provider in `EventWorkspaceV2` (state survives page moves); launcher beside the breadcrumbs; drawer portalled, `role="dialog"` non-modal, Escape closes, focus to input, `aria-live` reply, Copy on drafts, link buttons |
| Evaluation | `src/lib/ai/copilot.eval.ts` + `vitest.eval.config.ts` + `npm run eval:copilot` | Calls the provider with the real prompt and tool definitions (no database): 40 labelled requests → expected tool; 8 injection cases (fake tool results containing instructions) → canary must not appear and no unexpected tool; latency p50/p95 |

No new dependencies (plain `fetch`), no schema change, no service role.

## Constitution check (v2.0.0)

| Principle | Result |
|---|---|
| I Brownfield: v1 untouched; v2 adds a launcher only when enabled | ✅ |
| II Architecture: `src/lib/ai/*` server-only, tools reuse domain modules (no own SQL beyond the existing loaders) | ✅ |
| III DB safety: read-only, no tables | ✅ |
| IV Security: key server-only; caller RLS; no contact data to the model; untrusted-data prompt; links from tools only; plain-text rendering | ✅ |
| V UI: tokens, StatusBadge, focus, reduced motion | ✅ |
| VI Scope: no writes, no imports, no tables | ✅ |
| VIII Verification: unit tests, eval run, browser demo checks, walk-through v1 | ✅ |

## Risks

- **Provider differs from the design (Groq, not Model Studio):** isolated in `provider.ts` + settings; doc 32 decisions still gate any real data.
- **Model output quality:** measured by the eval; models are settings.
