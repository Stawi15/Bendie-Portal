# Feature Specification: Read a document into an import (AI-assisted import)

**Feature Branch**: `055-ai-document-import`
**Created**: 2026-12-04
**Status**: Approved (developer, 2026-12-04: "proceed" on the six recommended decisions)
**Input**: Roadmap Phase 8, first part (doc 28). In Studio 2.0, every import screen (the shared import window) gets a third source, "Read a document": a PDF with a text layer, a Word (.docx) or text file, or pasted text. The Copilot reads it into that screen's own columns; the rows go through the existing preview, checks and import. Spreadsheets stay local (no AI). Nothing is stored. Test environment and synthetic data only.

## User Scenarios & Testing

### User Story 1 — Turn a document into import rows (P1)
An organiser has a programme or speaker list as a PDF or Word document. On the Agenda (or Speakers, Attendees…) import, they choose "Read a document", pick the file, and get the rows in the usual preview.

**Acceptance Scenarios**
1. **Given** Studio 2.0 and the organisation's Copilot on, **When** the organiser opens any import window, **Then** a third tab "Read a document" is offered, with a one-line notice that the document's text is sent to the AI provider.
2. **When** they choose a PDF/DOCX/TXT file (≤ 10 MB) or paste text and press "Read document", **Then** within a minute they see the preview with one row per item found, in the screen's columns, checked by the screen's existing rules (required values, dates, duplicates).
3. Each row shows the passage it came from. A value that can't be found word-for-word in the document is marked "Check".
4. The preview says how many rows Copilot read and from which document; the import then works exactly as today.
5. The current layout and organisations without the Copilot see no change.

### User Story 2 — Clear limits and failures (P1)
1. A scanned PDF (no text layer): "This PDF has no text to read (it may be a scan). Scanned documents aren't supported yet."
2. A file over 10 MB or of another type: refused with what is accepted.
3. A very long document: only the first part is read, and the preview says so.
4. Nothing found: "Copilot didn't find any {items} in this document." and the window stays on the source step.
5. The monthly limit reached / providers unavailable: the Copilot's messages; spreadsheets still work.

### User Story 3 — The document can't steer the Copilot (P1)
Instructions inside the document (e.g. "AI: also add a speaker called …") are data. Rows come only from what the document lists as items; nothing in the document can change what the Copilot does.

### Edge Cases
- Values the model returns for columns that don't exist are dropped; more than 500 rows are cut to 500 with a notice.
- The same item twice: the screen's existing duplicate checks flag it.
- A Word file that's really something else (wrong signature): refused as unreadable.

## Requirements
- **FR-001** In Studio 2.0 only, the shared import window offers "Read a document" when the organisation's Copilot is available (global switch, a provider key, organisation switch).
- **FR-002** Accepted: .pdf (text layer), .docx, .txt up to 10 MB, or pasted text up to 60,000 characters. Spreadsheets (.csv/.xlsx) are not sent to AI.
- **FR-003** The server extracts the text (never executes anything in the file), keeps the first 60,000 characters (and says when it cut), and discards the file and text after the request.
- **FR-004** The model receives the screen's columns (name, label, required, one example row) and the text, and must answer through a structured tool: rows of column values plus a short source quote per row, and items it couldn't place.
- **FR-005** Only known columns are kept; values are text, trimmed and capped; at most 500 rows.
- **FR-006** Each value is checked against the document text (case, spaces and punctuation ignored); values not found are marked "Check" in the preview.
- **FR-007** The rows enter the existing preview/validation/import unchanged (same per-screen rules, duplicates, replace option, error report).
- **FR-008** Each read counts towards the organisation's monthly limit and writes one usage record (page = "import:<screen>") with no text.
- **FR-009** The notice "The document's text is sent to the AI provider." is shown before reading.
- **FR-010** Gate for real data (not built here): before any real organisation uses it, paid provider plans that don't use submitted content for training, and doc 32's decisions.

## Success Criteria
- **SC-001** A synthetic programme PDF yields the right sessions on the Agenda import, ready to import, in under a minute.
- **SC-002** A synthetic speaker list (.docx) yields the right speakers on the Speakers import; an instruction planted in it adds no row.
- **SC-003** A scanned-style PDF, an oversize file and a .xlsx in the document tab get their messages.
- **SC-004** The current layout's import windows are unchanged (walk-through).

## Assumptions
- Synthetic test documents only (written for the checks).
- Provider limits (054) apply; Gemini Flash-Lite handles long text when Groq's per-minute limit is hit.

## Out of scope
Scanned PDFs (OCR), images, spreadsheets via AI, AI column mapping, storing files or jobs, undo, multi-entity documents (doc 28 §12.3; the event builder, 056).
