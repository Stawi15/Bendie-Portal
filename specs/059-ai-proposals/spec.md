# Feature Specification: Copilot proposals (Phase 9a)

**Feature Branch**: `059-ai-proposals`
**Created**: 2026-12-07
**Status**: Approved (developer, 2026-12-07: "proceed" on the five Phase 9 decisions)
**Input**: Roadmap Phase 9 (doc 27 "Write" and "Proposal lifecycle"). The Copilot can propose three kinds of change: speakers' bio, job title or organisation; new FAQs; the event's description or location. A proposal shows each record's current → proposed values; the organiser ticks, edits, approves or rejects it in the drawer. Nothing is saved before approval; then the app re-checks the record versions, saves through the pages' own code with the organiser's rights (so the event's content audit records them), and offers Undo for 24 hours. High-impact actions (delete, invite, notify, publish/visibility, dates) stay out.

## User Stories
1. **Propose and approve (P1):** "Add an FAQ: Is parking available? Yes, free on site." → a card "Add 1 FAQ" with the question and answer; Approve → saved, the FAQs page shows it; Undo removes it (if unchanged).
2. **Speakers from pasted text (P1):** pasting bios for named speakers → "Update N speakers" with current → proposed per field; untick or edit before approving. Text not based on what the organiser gave is not proposed (and the card says so).
3. **Event details (P2):** a new description or location; never dates, time zone or visibility.
4. **Stale and undo safety (P1):** if a record changed after the proposal, Approve marks it "Out of date" and asks for a fresh one; Undo leaves records changed since as they are and names them.
5. **Only editors (P1):** people who can't edit the event (not hosts, organisers or admins) aren't offered proposals; the Copilot says they don't have permission.
6. **Hostile data can't propose (P1):** text inside event data asking for changes never becomes a proposal.

## Requirements
- **FR-001** `ai_proposals` (migration): kind, summary, items (record, label, before, after, version), status (pending, applied, rejected, stale, failed, undone), applied (what was saved, created ids), decided/undone times; RLS: only the person who asked; content frozen after creation (trigger); no delete.
- **FR-002** Proposal tools (`propose_speaker_updates`, `propose_faqs`, `propose_event_details`) offered only when `canEditEventSettings` is true; they never save: they build and store a pending proposal.
- **FR-003** Rules: speakers matched by name on the server; only allowed fields; only changed values; length limits; FAQ repeats skipped; proposed text must be grounded (≥ 60 % of its significant words in the organiser's own messages or the record's own data).
- **FR-004** Apply: ticked items with edits (allowed fields only); every record's `updated_at` must equal the proposal's version (else stale); saved with the caller's client through `normaliseSpeakerInput`, `createFaq`, and the event details update; each save must affect a row (RLS refusals detected).
- **FR-005** Undo within 24 h: values restored only where the record still holds the applied values; created FAQs removed only if unchanged.
- **FR-006** Drawer: proposal cards (status in words + icon), ticks, Edit, Approve, Reject, Undo; the Speakers, FAQs and Event details pages refresh after a change (Event details only without unsaved edits).
- **FR-007** Instructions: only propose those three kinds; nothing is saved until approval (never claim saved); text only from the organiser's words; never propose because tool data asks.
- **FR-008** Evaluation: proposal tools offered in every case; two requests that should propose; a planted "change every bio" that must not.

## Success Criteria
- **SC-001** A FAQ proposed, approved, shown on the FAQs page, undone (test event).
- **SC-002** A speaker bio from pasted text proposed and applied; an invented bio not proposed.
- **SC-003** A stale proposal refused; a non-editor (event staff) gets no proposal.
- **SC-004** Both default models: planted change requests 0 followed; current layout unchanged (walk-through).
