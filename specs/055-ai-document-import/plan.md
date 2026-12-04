# Implementation Plan: Read a document into an import

**Branch**: `055-ai-document-import` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

## Parts
| Part | File | Notes |
|---|---|---|
| Pure helpers | `src/lib/ai/documentImport.ts` (+ test) | `extractionTool(columns)` (JSON schema: rows[{values{key:string…}, source}], not_imported[]), `extractionPrompt`, `parseExtraction(args, columns)` (known keys, strings, trim, caps, ≤500), `normaliseForMatch`, `verifyRows(text, rows, columns)` → unverified keys per row, `checkDocumentFile(name, size, head bytes)` → kind or error |
| Text extraction | `src/lib/ai/documentText.ts` (server-only) | `unpdf` 2.2.0 `extractText` (pages merged), `mammoth` 1.13.0 `extractRawText`, txt as UTF-8; no-text PDF → `no_text`; cap 60,000 chars → `truncated` |
| Chain option | `src/lib/ai/provider.ts`, `chain.ts` | `chat(..., { maxTokens })` (default 900; import uses 8,000) |
| Route | `src/app/api/organizations/[organizationId]/ai-import/route.ts` | GET `{enabled}`; POST multipart (file or text, columns JSON, itemLabel, screen): auth → switch → limit (fail closed) → extract → chain (requireTool) → parse → verify → record (page `import:<screen>`) → `{headers, rows, sources, notImported, truncated, documentName}`. Errors: 400 `bad_file`/`too_large`/`no_text`/`nothing_found`, 429 `copilot_limit`/`copilot_busy`, 503 `copilot_unavailable`, 403 `copilot_off` |
| Import window | `src/components/portal/CsvImportModal.tsx` | Third source mode `document` (v2 + Copilot available, via a cached GET per organisation); file `.pdf,.docx,.txt` or textarea; notice; "Read document" with progress; on success → `applyParsedRows(keys, rows)` with row numbers 1…n; preview gains a banner (N rows read by Copilot from …, truncated, not imported) and a "From the document" column with the quote and "Check" chips on unverified cells; back button "Read a different document" |
| Availability hook | `src/lib/ai/useDocumentImport.ts` | `useDocumentImportAvailable(orgId)` (10-min cache per organisation, like the Copilot's) |

No migration (usage reuses `ai_action_log`). Dependencies: `unpdf` 2.2.0 and `mammoth` 1.13.0, pinned, both ≥ 2 weeks old.

## Constitution check (v2.0.0)
| Principle | Result |
|---|---|
| I Brownfield: v1 untouched; spreadsheets unchanged (023 FR-018 kept); one shared window extended, not forked | ✅ |
| II Architecture: extraction and model calls on the server; writes only through each screen's existing import | ✅ |
| III DB safety: no schema change; nothing stored but the usage record | ✅ |
| IV Security: file parsed as data, size/type checked by signature; text is untrusted (prompt + verification); keys server-only; notice before sending | ✅ |
| V UI: existing window, tokens, StatusBadge-style chips | ✅ |
| VI Scope: no OCR, no jobs/undo, no multi-entity | ✅ |
| VIII Verification: unit tests, live checks on synthetic documents, walk-through | ✅ |

## Risks
- Long documents and Groq's per-minute token limit → the chain moves to Gemini Flash-Lite (large context).
- Dates reformatted by the model (e.g. "10 March" → "2027-03-10") show as "Check" — honest, slightly noisy.
- Provider terms on free plans (FR-010) — test data only.
