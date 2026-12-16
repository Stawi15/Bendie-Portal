# Data model: 070 Copilot fallback hardening

No database entities and no migration. Everything below lives in memory, for one Copilot turn on the server.

| Name | Shape | Rules |
|---|---|---|
| Suspect line | `string` (one attachment line, fence markers excluded) | `isInjection(line)`, or it matches the broader suspect set (research R3). Never logged. |
| Fragment | `string` (normalised) | A web address or domain; a code-like token of 6 or more characters mixing letters with digits or `-`/`_` (not a date, time or flight code); or a run of 5 consecutive words. Excluded if it appears in the organiser's own words this turn. |
| Reply check result | `{ reply: string; removed: number }` | `removed` ≥ 0. If `removed > 0`, `reply` ends with `REPLY_NOTE` exactly once. If every sentence was removed, `reply` = `emptyReply(attachment names) + ' ' + REPLY_NOTE`. Contains no removed text. |
| `AnswerMeta.replyRemoved` | `number \| undefined` | Set only on attachment turns. |
| Usage `attachments` JSON | `{ documents, sheets, pasted, findings, replyRemoved? }` (numbers) | Existing `ai_action_log.attachments` `jsonb`. Must stay ≤ 200 bytes (TEST check constraint `ai_action_log_attachments_shape`). |

Constants: `REPLY_NOTE` and the `emptyReply` pattern (replyGuard.ts) and `ATTACHMENT_REMINDER` (attachments.ts). Their text is fixed in [contracts/reply-guard.md](contracts/reply-guard.md).
