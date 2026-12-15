# Research: 067c Copilot "Where this goes" sorter

Decisions for the plan, checked against the code on `redesign` at `d3a0e18` (067b merged).

## R1. One tool, one call, early return (as 067b)

- **Decision:** Add one Copilot tool, `sort_material`. The model calls it once with:
  - sheet column placements;
  - values extracted from shared document and pasted text;
  - things it could not place.

  The server checks the call. If the check passes, the turn ends at once with a `sort` payload, as `plan_analysis` does. A failed check goes back to the model as a normal tool error, within the existing rounds.
- **Rationale:** This matches 067b's proven path (`orchestrator.ts` early return), keeps to FR-016 (one request), and keeps the model away from rows and from saving. Document text is already in the turn: 067a fences shared attachments into the last user message. So no second "extraction call" is needed.
- **Alternatives:**
  - A separate extraction request per document, through the 055 `readDocument`. Rejected: it costs a second request against the limits and Groq's 7,000 tokens per minute, and it extracts for one list only.
  - A free-text card written by the model. Rejected: it can't be checked.

## R2. Destinations and fields come from the import screens

- **Decision:** A destination registry, `src/lib/ai/sorter/destinations.ts`, lists the FR-002 destinations in order. For each one it records:
  - its save path: proposal or import;
  - its page section;
  - whether it needs Planner;
  - its fields, which are the **import screen's own column keys**.

  The Planner pages keep their column lists inside the page today (`PEOPLE_CSV_COLUMNS`, `FLIGHT_CSV_COLUMNS`, `HOTEL_CSV_COLUMNS`, `VENDOR_CSV_COLUMNS`, `TASK_CSV_COLUMNS`, `CHECKLIST_CSV_COLUMNS`). These move unchanged into `src/lib/planner/importColumns.ts`, and the pages import them. Speakers (`SPEAKER_CSV_COLUMNS`) and agenda (`AGENDA_CSV_COLUMNS`) are already shared.
- **Rationale:**
  - Rows handed to a preview must parse with that page's own `parseRow`. Using the same keys means no translation layer.
  - Constitution II says logic needed by more than one caller is shared.
  - The move changes no behaviour.
- **Sensitive fields:** the participant columns `passport`, `dietaryRequirements` and `gender` are never offered to the AI (FR-013). The registry marks them `sensitive`.

## R3. Pre-filled import previews: reuse `takeCopilotRows`

- **Decision:** `CsvImportModal` gains one optional prop, `copilotRows?: { headers; rows; note }`. When the modal opens with it, the modal calls its existing `takeCopilotRows`, the path 055 documents and 057 drafts use. So the rows land in the same preview, checks and import with no matching step.
- The pages get the rows from a new client module, `src/lib/copilotImport.ts`:
  - `handOff(eventId, destination, payload)` keeps the rows in a module-level `Map`, in memory only (FR-008), and navigates to the page with `?import=copilot`;
  - `useCopilotImport(eventId, destination)` reads the rows once, removes the URL parameter, and returns `{ rows, done(), cancel() }`.

  The page opens its import modal with `copilotRows` and calls `done()` from `onImported`.
- **Rationale:**
  - This copies 067b's `copilotSelection` pattern (read once, URL parameter cleared), but uses memory instead of sessionStorage, because these rows hold personal data.
  - Client-side navigation keeps module memory. A full reload loses it, which is the intended behaviour (edge case "rows are never stored").
- **Alternative:** Rebuild each import inside the drawer. Rejected: it would duplicate eight imports and their permission rules (Option A in the blueprint).

## R4. Approval cards for event details, speaker profiles and FAQs

- **Decision:** In the `sort_material` tool case, extracted items for these destinations go through the existing builders:
  - **Event details:** `buildEventDetailsProposal`;
  - **Speakers that exist:** `buildSpeakerProposal`, matched by name on the server, as today;
  - **FAQs:** `buildFaqProposal`.

  They are stored with the existing `propose()`, and the reply carries them in `proposals`, so the drawer shows the usual `ProposalCard`s. The sort card's Review for these groups scrolls to that card. A group is done when its proposal's status is `applied`.
- **Speakers that don't exist yet** stay as import items. They go to the speakers import preview.
- **Grounding change (flag):**
  - Today `source`, the text that proposals may quote, is the organiser's own messages only. 067a kept attachment text out of it on purpose.
  - For `sort_material` only, `source` also includes the shared document and pasted text of this turn. That text is already cleaned: 067a strips lines with injected instructions, and 067c blanks ID-like numbers.
  - The organiser supplied that document themselves, so this is still "text the organiser supplies" (doc 30). Every proposal is still approved item by item.
- Proposal tools stay permission-gated: if the organiser can't propose a kind, that group says so and offers no Review (FR-010).

## R5. Checking extracted values against the source

- **Decision:** Every value in `items` must be found in the cleaned source text:
  - text values use `groundedShare` from `proposals.ts`, with the same threshold;
  - dates and times use `dateFound` from `documentImport.ts`.

  Values that fail are dropped and counted as `leftOut` on the card (FR-005, SC-003). Sheet placements carry no values, only column names, so they need no grounding.
- Constants are the one exception. A placement may set a fixed value for a field with fixed choices: the flight leg `arrival` or `departure`, and `accommodationRequired` true or false. These are checked against the allowed values, not the source.

## R6. ID blanking before text is sent

- **Decision:** Add a pure `blankIds(text)` in `src/lib/ai/attachmentGuard.ts`. It replaces runs that look like passport or national ID numbers with `[ID hidden]`. These are runs of 6 or more characters mixing letters and digits, or of 8 or more digits, that are not dates, times, phone numbers already masked, or flight codes. It returns a count, so the card can say sensitive-looking details were not read.
- It runs where 067a reads attachment text: in `documentText.ts`, straight after `guardText`, for PDF, Word, text files and pasted text. That is Bendie's own attachments route; the AI provider never sees it. The route returns `blankedIds` with the text, and the browser sends that count with the question. So it applies to every Copilot attachment, not only to sorting (flag: a small 067a behaviour change, and a safer one).
- **Alternatives:**
  - Blank only when sorting. Rejected: the question's intent isn't known when the file is read.
  - Blank in the browser. Rejected: the text is extracted on the server, and blanking it there means the unblanked text never even reaches the browser's memory.

## R7. Matching against existing records ("Already there")

- **Decision:** A pure module, `src/lib/ai/sorter/match.ts`, decides for each destination which built row matches an existing record. It reuses 067b's `normEmail` and `normName`.

  | Destination | Match on |
  |---|---|
  | Participants, speakers | Email, then full name. More than one match is "unclear". |
  | Flights | Participant (email or name) + leg + date |
  | Hotel stays | Participant + check-in date (or participant alone when there is no date) |
  | Agenda sessions | Title + start date |
  | Vendors | Description + category |
  | Tasks | Task |
  | Checklist | Item name |

  Text is compared with case, extra spaces and accents ignored. The differing fields are listed for matched rows.
- **Existing records:**
  - loaded with 067b's `loadPlanSources` for participants, flights, hotels, vendors, tasks, sessions and speakers;
  - checklist is a new loader in `load.ts`, using the existing GET route the checklist page uses;
  - FAQs need no matching, because the FAQ builder already drops repeated questions.
- If a list can't be loaded (`ListUnavailableError`), its group says the organiser can't add to it, and Review is not offered (FR-010).

## R8. Sensitive sheet columns placed by the browser

- **Decision:** `src/lib/ai/sorter/sensitivePlacement.ts` maps a sensitive heading to a participant field:
  - passport/ID → `passport`;
  - diet/allergy → `dietaryRequirements`;
  - gender/sex → `gender`.

  It uses `classifyHeading` plus a small set of word lists. Other sensitive headings go to "Not imported" with "sensitive, not imported".
- These columns are used only when the sheet also has columns placed on participants.
- The browser needs those cells, but 067b's `analysisSheetFrom` drops them. So the Provider's sheet entry gains `sensitiveCells`: per row, only the mapped sensitive columns. They stay in browser memory and are never sent.

## R9. Card, order and done state

- **Decision:**
  - A new `SortCard.tsx` sits under the assistant message, as `AnalysisAnswer` does. Its rows follow the FR-002 order.
  - Each group row shows: the destination, its source file, "N new" and "N already there" (a disclosure listing the differences), the unclear and left-out counts, its state (to review / done / can't add) and a Review button.
  - The Planner groups after Participants say "Import participants first" until the Participants group is done, because flights and hotels look participants up. Review stays available.
  - Done state is kept in the Provider for the conversation, never stored.
- The history line `[sorted: destinations…]` follows the 067b approach: the orchestrator strips it from history, so the model doesn't copy it.

## R10. Evaluation

- **Decision:** `copilot.eval.ts` gains a `sorter` mode (`EVAL_ONLY=sorter`). It uses 10 synthetic sheets (catalogs only) and 10 synthetic texts in `src/lib/ai/sorter/fixtures.ts`, each with expected destinations per column and per item. The cases cover:
  - planted instructions;
  - values not in the source;
  - sensitive headings and ID numbers;
  - a destination outside the allowed list.

  The score is the placement accuracy against SC-001 (90% or more). Refusal and neutralisation cases must all pass. It is run together with `adversarial` and `analysis` as the merge gate.

## R11. Additions made during the browser checks (2026-12-15)

These were not in the plan. Each one fixed a failure found in the browser checks on TEST. The evidence is in `verification.md`, under "Fixed during these checks" items 1–5.

- **Forced sort retry.**
  - **Decision:** when the organiser's message asks where shared material goes (`SORT_REQUEST` in `sorter/check.ts`) and material is shared, a reply with no tool call is asked again, offering only `sort_material` and requiring a tool call (`orchestrator.ts`). The eval's `sortFor` does the same.
  - **Rationale:** 067a skips its forced-tool retry for messages with attachments, so the model sometimes only acknowledged the sheet and no card appeared (FR-001, FR-003).
  - **Alternatives considered:** dropping 067a's attachment exception for every message. Rejected, because it would change 067a's behaviour beyond sorting.
- **Card scope by turn.**
  - **Decision:** `buildSortGroups` takes `sheetsInTurn` (the sheets attached to the question the card answers). A sheet with no placements is listed under Not imported only if it was attached in that turn.
  - **Rationale:** a text sort listed an earlier sheet's columns as Not imported (SC-006 noise).
  - **Alternatives considered:** sending the turn's sheets to the server. Rejected, because the browser already knows them.
- **Hand-off listeners.**
  - **Decision:** `handOff()` in `copilotImport.ts` also notifies a mounted `useCopilotImport` directly. The address path (`?import=copilot`) remains for pages being opened. On Logistics, the page switches to the handed-over sub-tab first (review fix).
  - **Rationale:** with the target page already showing, the address change alone didn't open the import (FR-007).
  - **Alternatives considered:** a full page reload. Rejected, because it loses the Copilot conversation.
- **Leniency for the Gemini fallback.**
  - **Decision:** `checkSort` accepts the sheet and tab at the top level of the call, and defaults to the only shared sheet. It also matches field names loosely (`full_name` → `fullName`). When no field is valid, it rejects with the valid names, so the model can correct itself.
  - **Rationale:** Gemini names the sheet once per call and uses snake_case, so every Gemini sort failed.
  - **Alternatives considered:** provider-specific prompts. Rejected, because the check is the trust boundary and stays provider-neutral. The checks of destination, field, grounding and shared columns are unchanged.
- **Non-sheet placements dropped silently.**
  - **Decision:** a column placement that names a document instead of a sheet is dropped without a Not imported note.
  - **Rationale:** the note ("no sheet called 'x.pdf'") meant nothing to the organiser. Document content arrives as items, never as columns.
