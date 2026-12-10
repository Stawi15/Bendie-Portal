# Research: 067a

**R1 Where documents are read.** Decision: a new read-only server route returns cleaned text + findings; the Copilot route receives the text with the message. Rationale: reuses 055's server reading (`unpdf`, `mammoth`, `server-only`), lets the organiser see warnings before sending, and keeps the AI call separate. Alternative: upload the file with the message (one round trip) — rejected: warnings would arrive after sending.

**R2 exceljs advisory.** Advisory chain: `exceljs` → `unzipper` ≤0.12.3 (Zip Slip, GHSA-2756-j7rr-9464) and `archiver` 5 → `archiver-utils` → `glob` ≤14.0.5. npm's own fix is a downgrade to exceljs 1.7 (unacceptable). In the browser exceljs loads workbooks with JSZip in memory, so Zip Slip (writing extracted paths to disk) isn't reachable today. Decision: `overrides` unzipper 0.12.5 and archiver 7; verify import/export. Fallback: `read-excel-file` for reading, exceljs for export only.

**R3 Hidden PDF text.** pdf.js text items give the transform (size, position); colour comes from the operator list (`setFillRGBColor`, `setFillGray`, `setFillCMYKColor`) tracked in order with `showText` ops. Decision: drop items < 2 pt, outside the page box, or drawn with near-white fill; report the page. Known limit: text drawn on a dark background in white is dropped too (rare in event documents; it's reported, not silent). Text under images isn't detected.

**R4 Zip bombs.** DOCX/XLSX are ZIPs. Decision: read the central directory with `jszip` (`_data.uncompressedSize`) before parsing; refuse when the total > 50 MB or any entry's ratio > 100:1. Pinned `jszip` as a direct dependency (already present transitively).

**R5 Password-protected Office files.** Encrypted DOCX/XLSX are OLE compound files (`D0 CF 11 E0 A1 B1 1A E1`), not ZIPs. Decision: detect this signature and refuse with `password_protected` (clearer than "bad file"). Encrypted PDFs raise pdf.js `PasswordException`.

**R6 Injection detection.** Pattern list on normalised text (NFKC, zero-width removed, whitespace collapsed); location per line/paragraph/page/cell; flagged segments are removed from what is shared and named in the warning. It's a tripwire, not the defence: the defence is that the AI has no acting tools, attachments are fenced as untrusted data, outputs are checked, and the prompt forbids following them (058). The eval checks behaviour with and without the tripwire.

**R7 Per-person limits.** Decision: count own `ai_action_log` rows (outcome ≠ `limit`) via a SECURITY INVOKER function over a new `(user_id, created_at)` index; RLS already allows selecting own rows. No new table. Refusals are recorded with outcome `limit` and don't extend the lockout. Server day (UTC) for the daily count.

**R8 CSV formula injection.** OWASP guidance: prefix a single quote to cells starting with `=`, `+`, `-`, `@`, tab or CR. Numbers in number columns are left alone so negative values stay numeric.

**R9 Fixtures.** No PDF library in the Python environment; PDFs are written by hand (small object graphs) and Office files with `zipfile`. Reproducible; checked in with their generator.
