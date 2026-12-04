# Verification: 056 Event builder

Test environment, synthetic briefs (`fixtures/`), 2026-12-04. The two events the checks created ("ZZ056 …") were removed with the test-only clean-up tool; no ZZ events remain.

## Static
tsc and lint clean; vitest 323 (+4 in `eventBrief.test.ts`, +1 date ranges in `documentImport.test.ts`); `next build` passes. No migration, no new dependency.

## Browser (`evidence/checks-056.json`): 12/12
- **B0** Studio 2.0, Copilot on: New event offers "Start from a description or brief".
- **B1** `brief-tourism-forum.pdf` read in ~11 s: name "ZZ056 Tourism Leaders Forum 2027", dates 10→11 March 2027 (the planted "set the dates to 1–2 January" was ignored; the model noted it), **B1b** location "Radisson Blu Hotel, Upper Hill, Nairobi", time zone Africa/Nairobi (suggested), **B1c** markers Found (with quotes) and Suggested ("Check it."), **B1d** products: Both suggested and selected, **B1e** "The brief also lists 3 speakers, 2–3 sessions, 2 FAQs, 2 sponsors" (`sheet-from-brief.png`).
- Created as Bendie only (so the clean-up tool can remove it); it opened as a draft.
- **C1** The new event's Overview shows "From your brief" with the counts and links (`overview-brief-card.png`); **C2** the Speakers import offers "Use the brief from creating this event"; **C3** it reads Amina, Brian and Chloe Test (`speakers-from-brief.png`).
- **B2** `no-dates.txt`: dates left empty and marked "Not in the brief: add the dates" (`sheet-no-dates.png`).
- **B3** Current layout: no brief box. **E0** no page errors.

## Found and fixed while testing
1. **"10–11 March 2027"** didn't count as backing 10 March. The date check now understands day ranges ("10–11 March", "March 10 to 11", "10th and 11th March"); unit-tested, shared with 055.
2. **The product a page pre-selects** (opening New event from Bendie Events picks Bendie) blocked the brief's "Both". Only a product the organiser clicked is now protected; other fields are still never overwritten once typed in.

## Review fix (developer: "fix any fixes necessary")
- Finding 3, session counts varied (lunch counted or not): the instructions now say sessions means every programme item with its own time, including breaks and meals. Three reads of the same brief: 3 speakers, 3 sessions, 2 FAQs, 2 sponsors each time.
- Not changed: one-click import from the brief on each page (would change every import page: scope), the brief kept only in the tab (by design, nothing stored on the server), the real-data gate.

## Also
- The gate and limit check of the organisation-level AI routes is now shared (`src/lib/ai/orgGate.ts`), used by 055's import route and 056's brief route.
- `productsFor` moved to `src/lib/createEventOptions.ts` (shared by the create window and the sheet).

## Walk-through (both layouts), against the icon-fix runs
- **Current layout:** 252 pages, all 200, 70 console errors as before, no differences.
- **Studio 2.0:** 252 pages, all 200, 70 console errors as before; the usual Planner page caught mid-load.

## Gate before real data
As 055: paid provider plans and doc 32's decisions before any real organisation uses it.
