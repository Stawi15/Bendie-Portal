# Feature Specification: Event Readiness Engine

**Feature Branch**: `034-event-readiness`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "Readiness engine (roadmap docs/bendie-revamp/36 Phase 4; doc 23; constitution v2.0.0). Architect decisions confirmed by the developer 2026-12-01: one rule registry evaluated on the server as the signed-in user; a single-event report (with Planner coverage) and a batched list report (Bendie rules + Planner provisioning); first rule batch as listed in the architect session (Planner name/date drift and Planner identity gaps deferred); 'has access' checks app roles only (access-code check pending the access-code read gap); shown in the Studio 2.0 layout only — a new Overview and the org Home/Events lists — while the current layout keeps today's Dashboard and 'N of 8'; verified against today's Dashboard on the test data and the seeded issues. Out of scope: sidebar dots, AI markers, publish gate, database changes."

## Context

Today an event's readiness is answered three different ways: the event Dashboard (required / recommended / optional sections), the organisation lists' "N of 8 setup basics", and a separate Planner coverage count. They disagree, count "one row" as done, and find no quality problems such as overlapping sessions or sessions without a speaker (doc 23, doc 13).

This feature introduces **one set of readiness rules** that produces one **readiness report** per event, used by the Studio 2.0 Overview and the organisation's event lists. It is also the source the Copilot will later explain (Phase 7), so rules are plain, deterministic checks with a reason and a link to the page that fixes them.

The new views appear only in the Studio 2.0 layout. The current layout keeps today's Dashboard and lists until rollout.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Know whether my event is ready (Priority: P1)

An organiser opens an event in the new layout and sees one headline: **Not ready**, **Ready with warnings** or **Ready**, with counts of blocking issues, warnings and recommended items done, overall and per area (Setup, Programme, People, Logistics, Content).

**Why this priority**: It is the question every organiser asks first; today it has three conflicting answers.

**Independent Test**: Open the Overview for a ready event, one with a blocking issue, and one with only warnings; check the headline and counts.

**Acceptance Scenarios**:

1. **Given** any blocking issue, **Then** the headline is "Not ready" and the blocking issues are listed first.
2. **Given** no blocking issue but at least one warning, **Then** the headline is "Ready with warnings".
3. **Given** neither, **Then** the headline is "Ready", even if some recommended items aren't done.
4. **Given** each area, **Then** it shows "Blocking n · Warnings n · Recommended x of y", counting only rules that apply to this event.
5. **Given** the headline, **Then** it is never shown as a single percentage.

---

### User Story 2 - See what's missing, why it matters and fix it (Priority: P1)

The organiser sees each issue in plain language with its count (for example "3 sessions have no speaker"), one sentence on why it matters, and a link that opens the page where it's fixed. "What's next" suggests the single most useful thing to do now.

**Why this priority**: A headline without a path to fix is not actionable.

**Independent Test**: On an event with seeded issues, follow each issue's link and check it opens the right page; check "What's next".

**Acceptance Scenarios**:

1. **Given** an issue, **Then** it shows a title, a count where meaningful, a "why" sentence and a "Fix" link to the page that resolves it.
2. **Given** issues of several severities, **Then** "What's next" is the first blocking issue, else the first warning, else the most valuable recommended item not done.
3. **Given** a rule that passes, **Then** it shows as done with its evidence (for example "12 sessions").
4. **Given** rules for modules the event doesn't use, **Then** they are not counted and are shown collapsed as optional.

---

### User Story 3 - Quality problems are found, not just empty sections (Priority: P1)

Readiness detects problems that make the app wrong for attendees: overlapping sessions in the same place, a speaker double-booked, sessions without a speaker, speakers without a bio or photo, networking questions without answer options, an event time zone the app can't show correctly, and members who can't receive an access code.

**Why this priority**: "Has one row" is not readiness (doc 23); these are verified real-world problems.

**Independent Test**: On the test data, the seeded overlap, the session without a speaker and the speaker without a bio are each reported with the right counts.

**Acceptance Scenarios**:

1. **Given** sessions that overlap in the same location or share a speaker at overlapping times, **Then** a warning lists how many sessions are affected, using the same rules as the Agenda page's conflict warnings.
2. **Given** sessions of type "session" with no speaker, **Then** a recommended item says how many.
3. **Given** speakers without a bio or without a photo, **Then** a recommended item gives the count (not pass/fail).
4. **Given** a networking question that asks attendees to choose but has no options, **Then** a warning says how many.
5. **Given** the event's time zone isn't the one the attendee app uses (Africa/Nairobi), **Then** a warning explains that the app will show times differently.
6. **Given** members without an email address, **Then** a warning says they can't receive an access code.

---

### User Story 4 - Compare events from the organisation's lists (Priority: P1)

On the organisation Home and Events lists (new layout), each event shows the same headline and counts as its Overview, instead of "N of 8 setup basics".

**Why this priority**: Organisers manage several events and need the same answer everywhere.

**Independent Test**: Compare each event's list headline with its Overview headline.

**Acceptance Scenarios**:

1. **Given** the organisation lists, **Then** each event shows its headline and blocking/warning counts, consistent with its Overview for the rules both evaluate.
2. **Given** a Planner event whose Planner setup failed or is stuck, **Then** the list shows it as Not ready with that reason.
3. **Given** many events, **Then** the list loads without one request per event.
4. **Given** the current layout, **Then** the lists still show "N of 8 setup basics" exactly as today.

---

### User Story 5 - Planner events show logistics coverage (Priority: P2)

For events using Planner, readiness reports whether Planner setup succeeded (with a retry path when stuck) and coverage counts: participants without a flight, without a hotel, without ground transport, as numbers rather than a fixed chain.

**Why this priority**: Planner organisers need the same single answer; coverage is today a chain of "next steps".

**Independent Test**: Open the Overview of the Planner test event; check provisioning status and the coverage counts against the Planner pages.

**Acceptance Scenarios**:

1. **Given** Planner setup didn't succeed, **Then** a blocking issue explains it; when it is stuck, the fix offers the existing retry.
2. **Given** participants, **Then** coverage reads "x of y have no flight / hotel / transport" for the modules this event uses and the user may view.
3. **Given** a Planner module the user can't view or that fails to load, **Then** that item shows "Not available" and is not counted as an issue.

---

### User Story 6 - Everyone sees only what they may see (Priority: P1)

Readiness is computed as the signed-in person, so anything they can't see doesn't count and nothing hidden is revealed. The current layout is unchanged.

**Why this priority**: Constitution IV; today's client counts silently returned 0 when refused (B1).

**Independent Test**: Open the same event's Overview as Stawi admin, organisation admin and event staff; compare.

**Acceptance Scenarios**:

1. **Given** a person who can't read some data, **Then** affected rules show "Not available" rather than a false "missing".
2. **Given** the report, **Then** it never includes personal details (only counts and record ids for opening filtered lists).
3. **Given** the current layout, **Then** the Dashboard and the organisation lists look and behave exactly as before.

### Edge Cases

- An event with no modules chosen (older events): all modules count as in use (today's rule).
- An event without dates or time zone: the basics rule is blocking; the overlap rule's "outside the event's dates" part is skipped.
- A staff-only event (no attendee role members but other app roles): "has app users" passes (doc 23 fix of today's attendee-only check).
- Global content rows (shown on every event) count for that event, as on today's Dashboard.
- The Planner database is unreachable: Planner items show "Not available"; the Bendie part still loads.
- A rule throws on unexpected data: that rule shows "Couldn't check" and the rest of the report still appears.
- Very large events (hundreds of sessions or members): the report still loads promptly.

## Requirements *(mandatory)*

### Functional Requirements

**Rules and report**

- **FR-001**: Readiness MUST be defined as a single registry of rules, each with an id, area (setup, programme, people, logistics, content), product (Bendie, Planner, both), when it applies, severity (blocking, warning, recommended, optional), a check returning done / issue / not applicable / not available (with optional count, total and record ids), a one-sentence "why" and a fix link to an existing page.
- **FR-002**: The report MUST give the headline (Not ready / Ready with warnings / Ready), per-area counts ("Blocking n · Warnings n · Recommended x of y"), every applicable rule's result, and "What's next".
- **FR-003**: Rules MUST be deterministic and computed on the server as the signed-in person; data they can't read MUST give "Not available", never "missing".
- **FR-004**: Module-dependent rules MUST apply only when the event uses that module (today's module rule, including "no choice = all"); others are optional and collapsed.
- **FR-005**: A failing rule MUST NOT break the report; it shows "Couldn't check".

**First rule batch**

- **FR-006**: The first batch MUST contain: event basics (name, start, end, time zone) — blocking; at least one member with an app role — blocking; members without an email — warning; at least one session — recommended; overlapping sessions (same location or speaker, using the Agenda conflict rules) — warning; sessions of type "session" without a speaker — recommended; speakers without bio or photo — recommended (count); an emergency contact — recommended; content for each module in use (today's section checks) — recommended, else optional; select-type networking questions without options — warning; Planner setup succeeded — blocking for Planner events; Planner coverage (participants, flights, hotels, ground transport) — recommended for Planner events; event time zone other than the app's — warning; public visibility — information.
- **FR-007**: Planner name/date drift, Planner participants without email, and the access-code check MUST be listed as deferred, not silently missing.

**Where it shows**

- **FR-008**: In the Studio 2.0 layout, the event's Overview MUST show the report: headline, per-area counts, grouped issue list with why and fix links, done items with evidence, collapsed optional items, and What's next.
- **FR-009**: In the Studio 2.0 layout, the organisation Home and Events lists MUST show each event's headline and blocking/warning counts from a batched report (no per-event request), replacing "N of 8".
- **FR-010**: The batched report MUST include the Bendie rules and Planner provisioning; Planner coverage MAY be omitted from lists and shown on the Overview.
- **FR-011**: In the current layout the Dashboard and the organisation lists MUST look and behave exactly as before.

**Safety and quality**

- **FR-012**: The report MUST contain no personal details: counts, rule ids, labels and record ids only.
- **FR-013**: Who can open an event, and what the database allows, MUST be unchanged; no database changes.
- **FR-014**: The overlap rule MUST reuse the Agenda's conflict rules, so the Overview and the Agenda page agree.
- **FR-015**: The new UI MUST use the Studio 2.0 tokens and status badges (icon plus text), keyboard access with visible focus, phone-width layout without sideways scrolling, and the copy standard.

### Key Entities *(include if feature involves data)*

- **Readiness rule** (code, not stored): id, area, product, applies-when, severity, check, why, fix link.
- **Rule result**: rule id, status (done, issue, not applicable, not available, couldn't check), count, total, record ids.
- **Readiness report** (derived, not stored): event id, headline, per-area counts, results, what's next, when computed.
- **List summary**: per event, headline and blocking/warning counts.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On the test data, every seeded issue (the Hall A overlap, the session without a speaker, the speaker without a bio) is reported with the correct count.
- **SC-002**: For every test event, the new report's view of required/recommended sections agrees with today's Dashboard where the rules overlap, and every difference is explained (for example staff-only events now pass).
- **SC-003**: The Overview and the organisation lists give the same headline for the same event in 100% of test events (for rules both evaluate).
- **SC-004**: The organisation lists load the readiness of all their events in one request.
- **SC-005**: The same event viewed by three roles never shows "missing" for data a role can't read.
- **SC-006**: In the current layout, Dashboard and lists show no visual or behavioural change (walk-through identical).
- **SC-007**: An organiser can go from the Overview to the page that fixes an issue in one action.

## Assumptions

- Severity, rule texts and fix links follow doc 23; wording follows the copy standard.
- The attendee app shows times in Africa/Nairobi (doc 40 M1); the time-zone warning reflects that until the app is fixed.
- Section content checks keep today's meaning ("at least one row", global rows count) for this batch; deeper quality rules come in later batches.
- Planner coverage reuses the existing Planner access chain and counts.
- Out of scope: sidebar completion dots, AI markers, a publish gate, the deferred rules (FR-007), and database changes.
