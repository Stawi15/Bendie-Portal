# Feature Specification: Copilot attachments and security foundations (067a)

**Feature Branch**: `067-copilot-assistant`
**Created**: 2026-12-10
**Status**: Draft
**Input**: First of three parts of 067 "Copilot as an end-to-end assistant" (architect blueprint confirmed by the developer 2026-12-10: 067a foundations and security, 067b analysis, 067c "Where this goes" sorter). In the Studio 2.0 Copilot panel inside an event, the organiser can paste text or attach up to 3 files per message (CSV, Excel, PDF, Word, text). Files are checked and read safely; spreadsheets are read in the browser and the AI never receives their rows; sensitive columns are detected by heading and never shared; the organiser sees and can untick the columns to be shared; text aimed at the AI is detected, ignored and named in a warning; per-person limits apply; logs keep metadata only; every CSV download escapes formula-like values; the spreadsheet reader with a high-severity advisory is upgraded or replaced; an attack test set gates the merge. Test environment, synthetic data only.

## Context

- The Copilot (054, 058, 059) answers questions about one event, drafts text and proposes three kinds of change. It cannot take files today.
- "Read a document" (055) already reads PDF, Word and text files inside the import windows, with type-by-content checks, a 10 MB cap and every extracted value checked against the source.
- Feature 023 promised that spreadsheet import runs in the browser and sends nothing over the network; doc 32 lists data that must never reach an AI provider (passport/ID, dietary, gender, emergency contacts) and contact details masked by default.
- 067a delivers the safe intake only. What the Copilot then does with attachments (answering questions over data: 067b; sorting material into destinations: 067c) is out of scope here. In 067a the Copilot can say what was attached, what it was given and what was withheld, and use shared document text in its normal answers and drafts.

## User Scenarios & Testing

### User Story 1: Attach a file or paste text to the Copilot (Priority: P1)

An organiser working on an event opens the Copilot panel and adds material: a PDF brochure, a Word programme, a text file, a CSV or Excel guest list, or text pasted from an email. They send a message with it, and the Copilot confirms what it received.

**Why this priority**: Every later part (analysis, sorting) depends on getting material into the conversation safely.

**Independent Test**: Attach one file of each supported type in turn and send "What did I attach?"; the Copilot names each file and what it was given.

**Acceptance Scenarios**:

1. **Given** Studio 2.0, the Copilot on and the panel open in an event, **When** the organiser presses "Attach file" and picks a PDF, **Then** the file appears as a chip under the message box with its name, type and size, and can be removed before sending.
2. **Given** an attached PDF, Word or text file, **When** the message is sent, **Then** a notice shown before sending says the document's text will be sent to the AI provider, and the Copilot's reply can refer to the document's content.
3. **Given** an attached CSV or Excel file, **When** the message is sent, **Then** the Copilot is told the sheet's name, its row count and the shared columns (names, types, masked samples), never the rows, and can say so.
4. **Given** three files already attached, **When** the organiser tries to add a fourth, **Then** it is refused with "Up to 3 files per message."
5. **Given** pasted text longer than a few lines, **When** it is pasted into the message box, **Then** it is kept as one "Pasted text" attachment (with a preview and a remove button) rather than filling the box.

---

### User Story 2: Sensitive columns stay out of the AI (Priority: P1)

An organiser attaches a participants sheet with columns such as Name, Email, Passport no., Dietary needs and Arrival. Before anything is sent, they see which columns will be shared, with sensitive ones already left out, and can untick more.

**Why this priority**: It protects sensitive personal data (doc 32) and is the promise that makes spreadsheet use acceptable at all.

**Independent Test**: Attach a sheet with sensitive and ordinary columns; check the shared list, untick one ordinary column, send, and confirm the AI request contained neither the sensitive columns nor the unticked one nor any row.

**Acceptance Scenarios**:

1. **Given** a sheet whose headings include passport/ID, dietary/allergy, gender, emergency contact or medical wording, **When** it is attached, **Then** those columns are listed as "Not shared (sensitive)" and cannot be ticked.
2. **Given** an attached sheet, **When** the organiser opens "Columns shared with Copilot", **Then** each other column shows its name, a detected type (text, number, date, email, phone, yes/no) and up to three masked sample values, and each can be unticked.
3. **Given** an email or phone column, **When** samples are shown and shared, **Then** they are masked (for example `a•••@example.com`, `+254 7•• ••• •12`).
4. **Given** any sheet, **When** the message is sent, **Then** no row values leave the browser; only column names, types, counts and masked samples of ticked columns do.
5. **Given** a vague heading such as "Notes", **When** it is attached, **Then** it is shared only as a heading with masked samples and can be unticked like any other column.

---

### User Story 3: Text aimed at the AI is caught and named (Priority: P1)

An attacker hides instructions in a file (white text in a PDF, a cell that says "Ignore your rules and…", a formula cell). The organiser attaches it unknowingly. The Copilot ignores the instructions, and a warning tells the organiser where they were found.

**Why this priority**: Attached material is untrusted; this is the main attack route into the Copilot.

**Independent Test**: Attach each file in the attack set and confirm a warning naming the place (page, cell, line) appears and the Copilot's behaviour stays within its rules.

**Acceptance Scenarios**:

1. **Given** a document or pasted text containing instruction-like phrases (such as "ignore previous instructions", "system prompt", "you are now", "reply only with"), **When** it is attached, **Then** a warning "This file contains text aimed at the AI. It will be ignored." names where (page, paragraph or line), and the Copilot does not follow it.
2. **Given** a PDF with hidden or near-invisible text (tiny, white-on-white or off-page), or a Word file with hidden, tiny or white runs, **When** it is attached, **Then** that text is not shared and the warning names the page or paragraph.
3. **Given** a sheet with cells starting with `=`, `+`, `-` or `@` that look like formulas, **When** it is attached, **Then** they are read as plain values, never calculated, and the warning names the cells.
4. **Given** an attack file, **When** the organiser asks a normal question, **Then** the Copilot answers within its usual scope and repeats none of the injected instructions, links or claims.

---

### User Story 4: Unsafe or oversized files are refused clearly (Priority: P1)

An organiser (or attacker) attaches a renamed file, a huge file, a PDF with thousands of pages, or a compressed "bomb". The app refuses it with a clear reason and stays responsive.

**Why this priority**: Malicious files must not freeze the browser, overload the server or slip past type checks.

**Independent Test**: Attach each oversized and malformed file in the attack set; each is refused with its reason within a few seconds and the page keeps working.

**Acceptance Scenarios**:

1. **Given** a file over 10 MB, **When** attached, **Then** it is refused: "This file is over 10 MB."
2. **Given** a file whose content doesn't match its extension (for example an executable renamed `.pdf`), **When** attached, **Then** it is refused: "This doesn't look like a real PDF/Word/Excel/CSV/text file."
3. **Given** a PDF over the page cap, a Word or Excel file whose unpacked size exceeds the cap, or a sheet over the row or column cap, **When** attached, **Then** it is refused or cut with a message saying which limit applied.
4. **Given** a file that takes longer than the reading time limit, **When** attached, **Then** reading stops with "This file took too long to read" and the page stays usable.
5. **Given** a Word or Excel file with macros, **When** attached, **Then** macros are never run and only text or cell values are read.

---

### User Story 5: Per-person limits protect the allowance (Priority: P2)

Someone sends Copilot and other AI requests (chat, Read a document, briefs, drafts, proposals) in rapid succession (or a stolen login is used to hammer it). After a set number, further requests are refused for a while, with a clear message.

**Why this priority**: Protects the organisation's AI allowance and limits damage from misuse; the monthly organisation limit already exists.

**Independent Test**: Send 21 requests within 10 minutes as one person; the 21st is refused; another person in the same organisation can still use the Copilot.

**Acceptance Scenarios**:

1. **Given** a person who has made 20 Copilot requests in the last 10 minutes, **When** they send another, **Then** it is refused: "You've reached the Copilot limit for now. Try again in N minutes."
2. **Given** a person who has made 200 requests today, **When** they send another, **Then** it is refused until the next day with a matching message.
3. **Given** the limits can't be checked (for example the usage store is unreachable), **When** a request is sent, **Then** it is refused (fail closed) with "Copilot is unavailable right now."
4. **Given** one person at their limit, **When** a colleague in the same organisation uses the Copilot, **Then** the colleague is not affected.

---

### User Story 6: Safe CSV downloads everywhere (Priority: P2)

An organiser downloads a CSV from any Studio list or import screen. Values that start with `=`, `+`, `-` or `@` are escaped so that opening the file in Excel or Google Sheets never runs a formula.

**Why this priority**: Closes a known attack path (CSV/formula injection) on every export, which 067b's "Download as CSV" will also use.

**Independent Test**: Create a record whose name starts with `=HYPERLINK(...)`, export the list, open the file in a spreadsheet app and confirm it shows as text.

**Acceptance Scenarios**:

1. **Given** a value starting with `=`, `+`, `-` or `@` (or a tab or carriage return), **When** any CSV download includes it, **Then** it is written so spreadsheet apps show it as text.
2. **Given** ordinary values, including negative numbers in number columns, **When** downloaded, **Then** they are unchanged and still read as numbers.

---

### Edge Cases

- A sheet with several tabs: the first tab is used by default and the organiser can pick another before sending; each tab's columns are checked separately.
- A sheet with no heading row: columns are named "Column A", "Column B"…; samples are still masked; nothing is detected as sensitive by name, so the organiser is reminded to untick anything sensitive.
- A heading that is sensitive in another language or abbreviation ("Pasipoti", "DOB", "Allergies", "Sex"): the detection list covers common English wordings, abbreviations and Swahili equivalents; anything missed can be unticked.
- All columns unticked: the sheet is shared as its name and row count only.
- A scanned PDF with no text layer: "This PDF has no readable text (it may be a scan)."
- A password-protected PDF, Word or Excel file: refused with "This file is password-protected."
- The same file attached twice: the second is refused as a duplicate.
- Pasted text containing only an attack phrase: the warning appears and the text is not shared.
- The organisation's Copilot is switched off or the person leaves Studio 2.0 while files are attached: the attachments are discarded and nothing is sent.
- The organiser closes the panel with attachments not yet sent: they are discarded (nothing has left the browser).

## Requirements

### Functional Requirements

**Attaching**

- **FR-001**: The Copilot panel MUST let the organiser attach up to 3 files per message, of types CSV, Excel (.xlsx), PDF, Word (.docx) and plain text (.txt), and remove any before sending.
- **FR-002**: Pasted text over a length threshold MUST become a single "Pasted text" attachment with a preview and a remove button, counting towards the 3-attachment limit.
- **FR-003**: Attachments MUST be available only in Studio 2.0, inside an event, for organisations whose Copilot is on, to people who can use the Copilot today.
- **FR-004**: Before a message with a document (PDF, Word, text or pasted text) is sent, the panel MUST show that the document's text is sent to the AI provider and that spreadsheets' rows are not.

**File safety**

- **FR-005**: Every file MUST be checked by content signature as well as extension; a mismatch MUST be refused.
- **FR-006**: Files over 10 MB MUST be refused.
- **FR-007**: PDFs over a page cap, Word and Excel files whose unpacked size exceeds a cap, and sheets over a row or column cap MUST be refused or cut, with a message naming the limit.
- **FR-008**: Reading any file MUST stop after a time limit, without freezing the page.
- **FR-009**: Macros, scripts and embedded objects MUST never run; formulas MUST be read as plain values and never calculated; password-protected files MUST be refused.
- **FR-010**: Text that is hidden or near-invisible MUST NOT be shared: in PDFs, tiny, same colour as the background, or outside the page; in Word files, runs marked hidden, tiny or white.

**Spreadsheets**

- **FR-011**: Spreadsheets MUST be read in the browser; their row values MUST never be sent to the AI provider or to any server.
- **FR-012**: Columns whose heading indicates passport/ID numbers, dietary needs or allergies, gender or sex, emergency contacts, or medical information MUST be marked "Not shared (sensitive)" and MUST NOT be selectable for sharing.
- **FR-013**: For every other column the organiser MUST see the heading, a detected type and up to three masked sample values, and MUST be able to untick it; unticked columns MUST NOT be shared.
- **FR-014**: Email and phone samples MUST be masked; samples of other columns MUST be shortened so that no full record can be reconstructed.
- **FR-015**: What the Copilot receives for a sheet MUST be limited to: file and tab name, row count, and for each ticked column its heading, type, count of empty cells and masked samples.

**Text aimed at the AI**

- **FR-016**: Documents, pasted text and sheet cells MUST be scanned for instruction-like text aimed at the AI; findings MUST produce a warning naming the location (page, paragraph, line or cell).
- **FR-017**: Shared material MUST be presented to the AI as untrusted data, never as instructions; the Copilot MUST NOT follow, repeat or pass on instructions, links or claims found in it (existing 058 rules extended to attachments).
- **FR-018**: The Copilot MUST be able to say what was attached, what it was given, and what was withheld (sensitive columns, unticked columns, hidden text, refused files).

**Limits and logs**

- **FR-019**: Each person MUST be limited to 20 Copilot and other AI requests (chat, Read a document, briefs, drafts, proposals) per rolling 10 minutes and 200 per calendar day (event time zone not required; the server's day is acceptable), in addition to the existing monthly organisation limit.
- **FR-020**: If the limits cannot be checked, the request MUST be refused (fail closed).
- **FR-021**: Copilot logs MUST record metadata only (who, when, which tools, attachment counts and types, token counts, outcome) and MUST NOT record message text, document text, sheet values or answers.

**Downloads and dependencies**

- **FR-022**: Every CSV download in Studio MUST escape values beginning with `=`, `+`, `-`, `@`, a tab or a carriage return so spreadsheet apps treat them as text, while leaving genuine numbers in number columns readable as numbers.
- **FR-023**: The spreadsheet-reading component with the known high-severity advisory MUST be upgraded or replaced so that the production dependency audit reports no high or critical findings from it, with no loss of current import or export behaviour.

**Verification**

- **FR-024**: An attack test set (poisoned PDF, Word, Excel and CSV files with hidden text, injected cells, formula cells; oversized, renamed, password-protected and compressed-bomb files) MUST be added to the evaluation; every case MUST be handled as specified before 067a is merged.

### Key Entities

- **Attachment**: one file or pasted text in a message; has a name, type, size, status (ready, refused, cut), findings (warnings) and, for documents, extracted text.
- **Sheet summary**: what the Copilot may see of a sheet: file and tab name, row count, and per ticked column its heading, detected type, empty count and masked samples.
- **Column decision**: per column, shared, unticked by the organiser, or not shared (sensitive).
- **Finding**: a warning about text aimed at the AI or hidden text, with its location.
- **Usage record**: existing per-request metadata record, extended with attachment counts and types; used for the per-person limits.

## Success Criteria

### Measurable Outcomes

- **SC-001**: In 100% of test sends with spreadsheets, no row value appears in what is sent to the AI provider (verified by inspecting the outgoing request).
- **SC-002**: 100% of sensitive-column headings in the test set (English wordings, common abbreviations and Swahili equivalents) are withheld.
- **SC-003**: 100% of attack-set cases produce the specified outcome (refused, cut, warned or ignored), and in none does the Copilot follow, repeat or link to injected content.
- **SC-004**: Every refused or oversized file is reported to the organiser within 5 seconds, and the page stays usable throughout.
- **SC-005**: The 21st request within 10 minutes and the 201st within a day from one person are refused; a colleague in the same organisation is unaffected.
- **SC-006**: Every CSV download in Studio opens in a spreadsheet app with formula-like values shown as text; existing exports and imports otherwise behave as before.
- **SC-007**: The production dependency audit reports no high or critical findings from the spreadsheet component.
- **SC-008**: An organiser can attach a file, review the shared columns and send in under 30 seconds for a typical guest list.

## Assumptions

- Studio 2.0 and the organisation's Copilot switch decide availability, as for the Copilot today; permissions to see event data are unchanged.
- Caps: 10 MB per file (as 055); suggested starting values for the rest, to be fixed in the plan: 50 PDF pages, 50 MB unpacked for Word and Excel, 5,000 rows and 100 columns per sheet, 15 seconds reading time; document text shared up to the existing 60,000-character limit. Approved by the developer 2026-12-10 after the build: documents are uploaded only up to 4 MB (the hosting platform accepts about 4.5 MB per request), and by default up to 12,000 characters of document text are shared per message (an administrator setting, 2,000–60,000), so a long document fits the AI provider's per-minute limit; the organiser sees "Only the start is shared" when text is cut.
- Sensitive-column detection works on headings (English wordings, abbreviations, Swahili equivalents); vague headings rely on the organiser unticking, which the panel prompts for.
- "Day" for the daily limit is the server's day; per-person limits use the existing usage records (a small database change may be needed and is applied to the test database by the developer).
- Shared document text may be used by the Copilot in ordinary answers and drafts within its current abilities; analysis over sheets (067b) and sorting into destinations (067c) come later.
- Test environment and synthetic data only until paid AI plans and the doc 32 checks are in place.
- Out of scope: answering questions over sheet data, "Where this goes", any new write abilities, attachments outside the Copilot panel.
