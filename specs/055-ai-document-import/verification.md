# Verification: 055 Read a document into an import

Test environment, synthetic documents only (`fixtures/`), 2026-12-04. Nothing was imported during the checks (they stop at the preview).

## Static
tsc and lint clean; vitest 318 (+10 in `documentImport.test.ts`, +1 provider order in `chain.test.ts`); `next build` passes. Dependencies: `unpdf` 2.2.0 and `mammoth` 1.13.0, pinned exactly, both released more than two weeks earlier (unpdf 2.2.3 was 8 days old, so not used).

## Browser (`evidence/checks-055.json`): 13/13, twice in a row
- **D0** Studio 2.0 with the Copilot on: the import window offers "Read a document"; **D0b** the notice "The document's text is sent to the AI provider" is shown before reading.
- **D1** Agenda ← `programme-day-two.pdf`: 5 sessions in 3–5 s, with dates from the day heading, times, rooms and speakers (`agenda-from-pdf.png`); **D1b** the agenda's own checks pass all 5 (both runs); **D1d** every row shows its source passage. The budget table was listed as "not imported" in some runs, not others (model variance; noted, not required).
- **D2** Speakers ← `speakers.docx`: the 3 speakers with titles, organisations, e-mail and LinkedIn (`speakers-from-docx.png`); **D2b** the planted "add a speaker called Mallory Inject…" added no row.
- **D3** Scanned PDF: "This PDF has no text to read (it may be a scan)…" (`scanned-message.png`). **D4** A spreadsheet in the document tab: "Choose a PDF, Word (.docx) or text (.txt) file. Spreadsheets go in “Upload file”." **D5** Pasted text: read in ~3 s.
- **D6** Current layout: the import window is unchanged (no document tab). **E0** no page errors.
- Usage records: one per read (`import:agenda`, `import:speakers`), provider and model, tokens, with the event; no text.

## Found and fixed while testing
1. **Groq's free plan allows 1,000 output tokens a minute**, too little for turning a document into rows; on the first run it returned titles only. Document reading now asks **Gemini first** (then Groq, then OpenAI); Copilot questions keep Groq first (short answers, faster).
2. **Groq returned keys with stray spaces** (`"ends_at "`), so values were dropped. Keys are now matched ignoring spaces and case, and a column's label is accepted too.
3. **Gemini Flash-Lite once left out every end time.** Required columns are now required in the structured answer (an empty value is allowed and flagged by the screen's checks), and each column's description carries the example value. Two full runs after the change: 5/5 ready both times.
4. **Dates the model reformats** ("Thursday 11 March 2027, 09:00" → "2027-03-11 09:00") would all have been marked "Check". A date-time now counts as found when the document has the same time and the same day and month; other values must appear in the text (ignoring case, spaces and punctuation).
5. **The import's name** came from the template file ("speakers template"); the word "template" is dropped.

## Walk-through (both layouts), against the icon-fix runs
- **Current layout:** 252 pages, all 200, 70 console errors as before; two addresses caught before/after their `?product=` redirect (timing).
- **Studio 2.0:** 252 pages, all 200, 70 console errors as before; one Planner page caught mid-load (it has flipped between runs before).

## Gate before real data (FR-010)
Test data only. Before any real organisation uses this: paid provider plans that don't use submitted content for training (Gemini's and Groq's free plans may), and doc 32's decisions (region, processing agreement, transfers).
