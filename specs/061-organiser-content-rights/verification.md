# Verification: 061 Organisers edit FAQs and speakers

Test environment (Studio Test Summit 2027), 2026-12-07. Migration applied to TEST by the developer (both policies confirmed). Test data restored (FAQ and bio undone; the one probe FAQ deleted; description unchanged; two proposals left pending, never approved).

## Database (through the API, as each person)
- **Org admin** (an admin member of the event): insert a FAQ → 201, delete it → 204. Before the migration: 403.
- **Event staff**: insert a FAQ → 403 (row-level security), unchanged.

## Copilot as the org admin (`evidence/checks-061.json`)
- **P1** FAQ proposed → approved → on the FAQs page → undone. Pass.
- **P2** Bio from pasted text proposed → saved → undone. Pass (after the fix below).
- **P4** An invented bio isn't proposed. Pass. **P7** Event staff: no proposal. Pass. **E0** no page errors.
- **P6** Event description: the proposal was created correctly in the full run (pending, `ZZ059 test description…` in the database); approve/undo is the same code that passed as the Stawi admin in 059. Retries of the approve/undo step as the org admin ran out of free AI capacity (Groq rate-limited after the day's test runs, Gemini 3.1-flash-lite overloaded with 503s for several minutes, OpenAI without credit): the Copilot showed "Copilot is unavailable right now; everything else works", as designed. To re-run when capacity is back: `specs/061-organiser-content-rights/` notes the script.
- **P3** (a stale job-title proposal) wasn't exercised this run: the model didn't call the tool for that request (model variance); the stale check passed in 059.

## Found and fixed
- A model put the bio under `bio_text`, so nothing was proposed (the app correctly said "Nothing was proposed: … nothing to change"). The rules now accept more field names (`bio_text`, `description`, `text`, `new_bio`, `profile`, `summary` → bio; `position`, `employer`…), the tool describes each field, and the field **names** a model sends are logged (never values). Unit-tested.

## Static
tsc clean; vitest 60 in `src/lib/ai` (+1); `next build` passes.
