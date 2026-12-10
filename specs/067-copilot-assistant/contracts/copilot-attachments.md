# Contracts: 067a

## POST /api/events/[eventId]/copilot/attachments

Reads one document; never calls the AI; stores nothing. `Cache-Control: no-store`.

Request: `multipart/form-data` with `file` (PDF/DOCX/TXT ≤ 10 MB) **or** JSON `{ "text": string }` (pasted, ≤ 200,000 chars before capping).

200: `{ name, kind, pages?, text, truncated, findings: Finding[] }`

Errors (`{ error }`):

| Status | error | Meaning |
|---|---|---|
| 400 | `bad_type` / `bad_file` | not a supported type / content doesn't match |
| 400 | `password_protected` | encrypted PDF or Office file |
| 400 | `no_text` | scanned PDF |
| 413 | `too_large` / `too_many_pages` / `unpacked_too_large` | caps |
| 408 | `too_slow` | over 15 s |
| 401/403 | `not_authenticated` / `forbidden` / `copilot_off` | access |
| 429 | `copilot_user_limit` (+ `retryAfterMinutes`) | person over limit |
| 503 | `copilot_unavailable` | limits unreadable (fail closed) |

## POST /api/events/[eventId]/copilot (extended)

Request gains `attachments?: (DocumentAttachment | SheetAttachment)[]` (≤ 3; data-model). Invalid → 400 `invalid_attachments`. New errors: 429 `copilot_user_limit`, 503 `copilot_unavailable`. Response unchanged.

## Other recording AI routes

`ai-import`, `ai-brief`, `ai-draft`, proposals: same 429 `copilot_user_limit` / 503 `copilot_unavailable` before any AI call.
