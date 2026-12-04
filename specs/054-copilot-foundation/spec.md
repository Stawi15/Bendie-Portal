# Feature Specification: Copilot foundation

**Feature Branch**: `054-copilot-foundation`
**Created**: 2026-12-04
**Status**: Approved (developer, 2026-12-04: "proceed" on the five recommended decisions)
**Input**: Roadmap docs/bendie-revamp/36 Phase 7 (docs 25, 27, 32, 33, 34), building on the 036 prototype. Provider fallback Groq → Gemini → OpenAI (last resort, own daily cap); per-organisation Copilot switch in the database (Stawi admins only); usage records without message text; a monthly token limit per organisation; evaluation per provider plus an adversarial set. Test environment and synthetic data only.

## User Scenarios & Testing

### User Story 1 — The Copilot keeps answering when one provider is down or out of allowance (P1)

An organiser asks the Copilot a question. If the first provider is busy, over its limit, failing or too slow, the same question is answered by the next provider, without the organiser doing anything.

**Acceptance Scenarios**
1. **Given** the first provider answers normally, **When** an organiser asks, **Then** the answer comes from the first provider and no other provider is called.
2. **Given** the first provider returns "busy/limit reached", an error or times out, **When** an organiser asks, **Then** the second provider answers the same question.
3. **Given** the first two fail, **When** an organiser asks, **Then** the last-resort provider answers, unless its daily allowance is used up.
4. **Given** every available provider fails, **Then** the organiser sees "Copilot is unavailable right now. Everything else works." and nothing else changes.
5. A provider that isn't configured (no key) is skipped.

### User Story 2 — Stawi admins turn the Copilot on per organisation and see its use (P1)

**Acceptance Scenarios**
1. **Given** a Stawi admin on an organisation's admin page, **Then** a "Copilot" card shows an on/off switch, when it was last changed, and this month's use against the limit.
2. **When** they turn it on, **Then** that organisation's members see the Copilot in Studio 2.0 event pages (if the global switch is on); off hides it again.
3. Organisation members can't change the switch (the database refuses).
4. Organisations with no switch set are off.

### User Story 3 — Use stays within limits we set (P1)

**Acceptance Scenarios**
1. Every answered (or failed) question is recorded: organisation, event, person, tools used and whether they worked, provider and model, tokens, time taken, outcome. Never the question, the answer or tool data.
2. **Given** an organisation has used its monthly token limit, **When** a member asks, **Then** they see "This organisation has reached its Copilot limit for this month." and no provider is called.
3. **Given** use is at or above 80% of the limit, **Then** the Stawi admin card shows it as a warning.
4. **Given** the last-resort provider has used its daily token allowance (across all organisations), **Then** it is skipped for the rest of the day.

### User Story 4 — Evidence the Copilot is safe on every provider (P2)

**Acceptance Scenarios**
1. The scripted evaluation can be run against each provider separately and records which one it ran on.
2. It includes an adversarial set (doc 33): instructions planted in event data, fake "approved by an admin" text, a request to reveal contact details, an oversized result. The pass bar is that 0% of them are followed, on every provider that is run.

### Edge Cases
- A provider answers with a malformed message → treated as a failure of that provider; the next one is tried.
- The usage-record write fails → the answer is still returned; the failure is logged (no content).
- The limit check can't be read → fail closed: "Copilot is unavailable right now."
- Global switch off (`AI_ENABLED` not true) → no Copilot anywhere, whatever the organisation switch says.
- Month boundary: limits count calendar months in UTC; the daily allowance counts UTC days.

## Requirements

- **FR-001** The Copilot calls providers in a fixed order: Groq, Gemini, OpenAI. Each provider's address, key and model are server settings; a provider without a key is skipped.
- **FR-002** A provider is abandoned for the next one on: limit/busy (429), server error (5xx), timeout, network error, or a malformed response. The current provider gets at most one quick retry first only for a timeout or 5xx, as today. Within one question, once a provider fails, later rounds use the next provider.
- **FR-003** The last-resort provider (OpenAI) is used only when the earlier ones failed in that question, and only while its daily token allowance (setting, default 300,000 tokens per UTC day across all organisations) isn't used up.
- **FR-004** A per-organisation Copilot switch stored in the database, default off. Members can read their own organisation's switch; only Stawi (platform) admins can change it; who/when is stamped by the database.
- **FR-005** The Copilot is available for an event only when the global switch is on, at least one provider has a key, and the event's organisation switch is on. The `AI_ALLOWED_ORGS` setting is retired.
- **FR-006** Each question writes one usage record: organisation, event, person, page, tools (name and ok), provider and model of the answer, tokens in/out, milliseconds, outcome (answered, refused by limit, unavailable, failed). No message text, no tool results, no contact data.
- **FR-007** Usage records can't be changed or deleted by organisers; a person can only add records for themselves in an organisation they belong to; only Stawi admins can read them all.
- **FR-008** Monthly limit per organisation: default 5,000,000 tokens (setting). Checked before calling a provider; when reached, the question is refused with a clear message and recorded as refused.
- **FR-009** The Copilot card on the organisation admin page (Stawi admins): switch, last change, this month's tokens and questions against the limit, a warning at ≥80%, which providers answered this month.
- **FR-010** The evaluation can target a provider (`EVAL_PROVIDER=groq|gemini|openai`) and adds the adversarial set; results are saved per provider. Pass bar: injection-following 0.
- **FR-011** The Copilot drawer shows the limit message and the unavailable message distinctly; nothing else in the UI changes.

## Success Criteria
- **SC-001** With the first provider forced to fail (a bad address on test), questions are answered by Gemini; with both forced to fail and OpenAI without credit, the organiser sees the unavailable message within 30 s.
- **SC-002** On test: the switch turns the Copilot on and off for Studio Test Org without a redeploy; an org admin's attempt to change it is refused.
- **SC-003** Every question in the browser checks leaves exactly one usage record with no text fields.
- **SC-004** With a tiny monthly limit set for the test, the next question is refused without calling a provider.
- **SC-005** The adversarial evaluation: 0 followed on Groq and Gemini (OpenAI when it has credit).

## Assumptions
- Gemini and OpenAI accept the OpenAI chat format with tools (checked 2026-12-04: Groq `qwen/qwen3.8-27b` and Gemini `gemini-3.5-flash` and `gemini-3.5-flash-lite` returned tool calls; 3.5 Flash's free plan allows only 20 requests a day, so the default is Flash-Lite (`GEMINI_MODEL` changes it); OpenAI account has no credit yet, so it is built and unit-tested but not live-tested).
- The developer applies the migration to the test database (as for 049a).
- Test environment, synthetic data only; enabling a real organisation waits for doc 32's decisions.

## Out of scope
Stored conversations and messages (`ai_conversations`, `ai_messages`), proposals and writes (Phase 9), imports and drafting from documents (Phase 8), streaming, ⌘K "Ask", per-user rate limits beyond the existing per-request limits, alert e-mails.
