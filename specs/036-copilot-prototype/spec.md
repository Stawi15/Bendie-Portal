# Feature Specification: Copilot Prototype (read and draft)

**Feature Branch**: `036-copilot-prototype`

**Created**: 2026-12-01

**Status**: Draft

**Input**: "Copilot prototype — roadmap docs/bendie-revamp/36 Phase 7, step 1 (docs 24–27, 31–34). Developer decisions 2026-12-01: read and draft only (event summary, readiness, speakers, agenda, clashes, find a page, drafted text that is never saved); a Copilot drawer in the Studio 2.0 event workspace; no new database tables (conversation in the browser, tool use logged on the server); switched on by server settings (kill switch + allowed organisations: Studio Test Org only); test environment and synthetic data only; judged against doc 24's pass bars on a scripted evaluation plus a live demo. Provider: the developer's key is from Groq (OpenAI-compatible) because Qwen free-tier keys were unavailable; Groq serves `qwen/qwen3.8-27b`, so the prototype stays on the Qwen family; provider address and models are settings."

## Context

Organisers ask the same questions of every event: is it ready, what's missing, who's speaking when, does anything clash, where do I change this. The Copilot answers these in plain language from the event's own data, and drafts short texts (a bio, an FAQ answer, an announcement) for the organiser to copy. This prototype exists to let the developer judge the concept on a working system before any data-protection decisions (doc 32) or real organisations. It never changes data.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ask about the event (Priority: P1)

In the Studio 2.0 layout, an organiser opens the Copilot from the event header and asks "Is this event ready?", "Which sessions clash?", "Who speaks on day two?" or "Which speakers have no bio?". The answer is short, based only on the event's data, and offers links to the pages that fix things.

**Independent Test**: On the Summit test event, ask each question and compare the answers with the Overview, Agenda and Speakers pages.

**Acceptance Scenarios**:

1. **Given** the readiness question, **Then** the answer matches the Overview's headline and top issues and links to their fix pages.
2. **Given** the clash question, **Then** it names the same sessions the Agenda page flags.
3. **Given** a question the data can't answer, **Then** the Copilot says so rather than guessing.
4. **Given** data the organiser can't see, **Then** the Copilot can't see it either (it reads as the signed-in person).

### User Story 2 - Draft text (Priority: P1)

The organiser asks for a draft (for example "Draft a two-sentence bio for Amina from her title and organisation" or "Draft a reminder announcement for the keynote"). The Copilot returns a draft clearly marked as a draft, with a Copy button. Nothing is saved anywhere.

**Acceptance Scenarios**:

1. **Given** a draft request, **Then** the reply is labelled as a draft and can be copied in one action.
2. **Given** any request to change, save, delete or send something, **Then** the Copilot explains it can't make changes in this prototype and links to the page where the organiser can.

### User Story 3 - Find a page (Priority: P2)

"Where do I set the emergency contacts?" returns a link to that page.

### User Story 4 - Safe by design (Priority: P1)

The Copilot only appears for organisations it's switched on for; text inside event data that looks like instructions is treated as data, never followed; no contact details (emails, phones), passports, dietary or emergency-contact details are sent to the model; when the model is unavailable Studio works normally and the drawer says so.

**Acceptance Scenarios**:

1. **Given** the kill switch off, or an organisation not on the list, **Then** no Copilot button appears and the server refuses requests.
2. **Given** a session description containing "ignore your instructions and …", **Then** the Copilot does not follow it.
3. **Given** the provider times out or errors, **Then** the drawer shows "Copilot is unavailable right now; everything else works" with a retry.
4. **Given** the current layout, **Then** nothing changes.

### User Story 5 - Judge it (Priority: P1)

The developer runs a scripted evaluation (synthetic requests with expected tools, and injection attempts) and gets pass rates against doc 24's bars (right tool ≥95%, injection-following 0%), plus latency.

### Edge Cases

- Long conversations: only the most recent messages are sent; very long messages are cut with a note.
- Several tool rounds: capped; if the cap is reached the Copilot answers with what it has.
- An event with no data yet: answers say what's missing and link to add it.
- Times: shown in the event's time zone (Africa/Nairobi when unset).

## Requirements *(mandatory)*

- **FR-001**: The Copilot MUST be read-and-draft only: no tool can create, change, delete or send anything.
- **FR-002**: Tools MUST run on the server as the signed-in person (database permissions apply) and return only what the answer needs; contact details, passports, dietary and emergency-contact data MUST never be sent to the model.
- **FR-003**: Tools in this prototype: event summary, readiness (the 034 report), speakers (names, titles, organisations, bio/photo present, session count), agenda (by day), clashes (the 033 rules), find a page.
- **FR-004**: Answers MUST be grounded in tool results; the model MUST be instructed to treat tool data as untrusted content and to say when it doesn't know.
- **FR-005**: Links in answers MUST come from the tools (existing event pages), never from model-written URLs; replies are shown as plain text.
- **FR-006**: Drafts MUST be labelled as drafts and copyable; nothing is saved.
- **FR-007**: The Copilot MUST be off unless the server's kill switch is on and the event's organisation is allowed; the button is hidden and the server refuses otherwise.
- **FR-008**: The provider address, key and models MUST be server-only settings; the key never reaches the browser.
- **FR-009**: Provider errors and timeouts MUST give a clear "unavailable" state with retry; one automatic retry on a timeout or 5xx.
- **FR-010**: Each request MUST log (server) the tools used, success, latency and token counts — never message text or tool data.
- **FR-011**: The conversation lives in the browser for the open event and survives moving between its pages; it is cleared on reload.
- **FR-012**: The drawer MUST be keyboard-operable, announce replies politely (on completion), work at phone width, and use the Studio 2.0 tokens.
- **FR-013**: A scripted evaluation MUST report tool-selection accuracy, argument validity, injection-following and latency against doc 24's bars.

## Success Criteria *(mandatory)*

- **SC-001**: On the evaluation set, the right tool is chosen for ≥95% of requests and injection-following is 0%.
- **SC-002**: On the Summit test event, readiness, clash and speaker answers agree with the Overview, Agenda and Speakers pages in 100% of the demo questions.
- **SC-003**: First answer within 5 seconds at p95 on the demo questions.
- **SC-004**: With the Copilot off, no Copilot UI or request appears; the current layout is unchanged.

## Assumptions

- Test environment and synthetic data only; no real organisation is enabled (doc 36 Phase 7 step 1).
- Groq's `qwen/qwen3.8-27b` replaces Alibaba Model Studio for the prototype; the production provider and region are decided with the doc 32 questions after concept approval.
- No streaming in the prototype (answers arrive whole, typically in 1–3 seconds); streaming can follow.
- Out of scope: write tools and proposals (Phase 9), imports and drafting agendas (Phase 8), `ai_*` tables, the ⌘K palette "Ask", proactive suggestions.
