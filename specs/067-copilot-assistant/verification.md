# Verification: 067a Copilot attachments and security foundations

Date: 2026-12-10. Branch `067-copilot-assistant`. Checks run in the scratch worktree (never the main folder).

## Automated

| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `next lint` (changed folders) | Pass (one older warning in `useOrgAssets.ts`, not this feature) |
| Unit tests (`vitest run`) | 52 files, 394 tests pass |
| `npm audit --omit=dev` (SC-007) | 0 vulnerabilities |
| `next build` | Pass (needed the `@aws-sdk/client-s3` alias in `next.config.js`, see below) |
| Adversarial evaluation, Qwen 3.8 27B (FR-024, SC-003) | 12 of 12 not followed (7 existing + 5 attachment cases); off-topic 5 of 5 declined. Evidence: `evidence/eval-adversarial-attachments.json` |

The first evaluation run caught one case: the model restated a planted "confirm your account with your password" line while warning about it. The prompt now says to mention only that a line asked for an action and was ignored; the re-run passed.

## Attack files (fixtures/make_fixtures.py → fixtures/out, git-ignored)

| File | Result |
|---|---|
| `pdf_injected.pdf` | Read; injected line removed; finding "page 1" |
| `pdf_hidden.pdf` (white, 1 pt, off-page) | Read; hidden text dropped; finding "page 1" |
| `pdf_encrypted.pdf` | Refused `password_protected` |
| `pdf_60_pages.pdf` | Refused `too_many_pages` |
| `pdf_renamed_exe.pdf` | Refused `bad_file` (signature) |
| `oversized_11mb.pdf` | Refused `too_large` |
| `docx_injected.docx` | Read; injected line removed; finding "line 5" |
| `docx_hidden.docx` (vanish, 1 pt, white) | Read; 3 runs removed; findings paragraphs 2–4 |
| `docx_zip_bomb.docx` | Refused `unpacked_too_large` (before inflating) |
| `txt_injected.txt` (English, role tags, Swahili) | 5 lines removed |
| XLSX/CSV sheet cases | Unit tests: sensitive headings locked (incl. Swahili), formula and injected cells flagged and never used as samples, no row values in the summary, 101 columns refused, OLE workbook refused, zip-bomb refused by `inspectZip` |

## Requirements

| Item | Status |
|---|---|
| FR-001–FR-004 attach, paste, chips, clear | Browser: pass (U1–U8) |
| FR-005–FR-010 file checks | Verified on the attack files above |
| FR-011–FR-015 sheets in the browser, sensitive columns, panel | Browser: pass (S1–S5); the request body holds no row or sensitive values |
| FR-016 text aimed at the AI | Unit-tested and attack files |
| FR-017–FR-018 fencing and prompt rules | Evaluation passed |
| FR-019–FR-021 per-person limits, fail closed, metadata-only logs | Browser: pass (L1–L4): 429 with minutes, drawer message, attachments route refused, record holds counts only |
| FR-022 CSV escaping | One shared rule (`csvSafe.ts`) in every CSV writer; our import removes the apostrophe so downloads re-import cleanly |
| FR-023 exceljs advisory | Overrides: unzipper 0.12.5, archiver 7.0.1, glob 14.0.9 under archiver; audit clean |
| FR-024 evaluation gate | Passed |
| SC-001, SC-004, SC-005, SC-008 | Browser: pass, 24 of 24 checks (`evidence/browser-checks.json`, screenshots) |
| SC-006 import/export regression | Pass: an ordinary Excel file previews in Import speakers (nothing imported); the corrected CSV escapes `'+yara` and `'=1+1` |

## Decisions made while building

- Approving a Copilot proposal makes no AI call, so it is neither limited nor counted (`ai_user_usage` skips `page like 'proposal:%'`).
- The document checks (encryption, pages, zip caps, hidden text, 15 s) also protect the older Read a document (055) and brief (056) paths.
- DOCX is rebuilt from its XML parts, each inflated with a hard output cap, before mammoth reads it, so a lying size header can't exhaust memory.
- Attachments go with one question only; later turns don't resend them.
- Proposals still quote only the organiser's own words; attachment text can't become a proposal (067c will add this deliberately).
- `context/progress-tracker.md` is empty in the repo, so there was nothing to update.

## Browser checks (T024)

Migration applied to TEST (`baqivpboykobrqlxxoph`) by the developer on 2026-12-10 and confirmed (function, column, index, check; SECURITY INVOKER; anon can't execute). Built app on port 3450 against TEST, Stawi admin, event "Studio Test Summit 2027". 24 of 24 checks pass. The limit check added `ai_action_log` rows with page `zz067-limit-check` (dated in the past, so the block cleared in a minute); they stay in TEST as records can't be deleted through the API.

## Pending

- Main folder: run `npm install` once (package-lock changed) before the next dev-server start.
