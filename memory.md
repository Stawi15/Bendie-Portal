# Memory: 067a Copilot attachments and security foundations (built, converged, not merged)

Last updated: 2026-12-10

## What was built

- Branch `067-copilot-assistant` (local only, not pushed). Commits: d9d5e3e (spec/plan/tasks), 48e6a67 (build), e35848a (review fixes), a3be2b9 (convergence T028–T034), a598b2a (text sample masking). `specs/067-copilot-assistant/tasks.md` T001–T034 all [X].
- In the Copilot drawer, organisers can attach up to 3 files per message (CSV, XLSX, PDF, DOCX, TXT), or paste long text.
  - **Documents:** read by the new read-only route `src/app/api/events/[eventId]/copilot/attachments/route.ts`. It makes no AI call and stores nothing.
  - **Spreadsheets:** summarised in the browser through a Web Worker (`src/lib/sheetParse.worker.ts`). Rows never leave the browser.
- Core modules in `src/lib/ai/`: `attachments.ts`, `attachmentGuard.ts`, `sensitiveColumns.ts`, `sheetSummary.ts`, `documentText.ts`/`documentImport.ts`, plus per-person limits in `chain.ts`/`usage.ts`/`orgGate.ts`.
- UI in `src/components/copilot/`: `AttachmentChips.tsx`, `SheetColumnsPanel.tsx`, `FindingsList.tsx`. `CopilotDrawer.tsx` and `CopilotProvider.tsx` were changed.
- CSV formula escaping for every Studio CSV download: `src/lib/csvSafe.ts`.
- Migration `supabase/migrations/copilot_attachments_limits.sql`:
  - adds `ai_action_log.attachments` (counts only) and the `ai_user_usage()` RPC;
  - applied to Bendie TEST and verified;
  - added to the runbook as migration 6. Order matters: it must run before the code deploys, otherwise the Copilot returns 503.
- Convergence additions:
  - DB types in `src/types/database.ts`;
  - sheets with no heading row get "Column A/B/C";
  - refused files reach the Copilot as name and fixed reason only;
  - duplicate files are refused;
  - "Try again tomorrow" when the daily limit is reached;
  - the dependencies are recorded in `context/code-standards.md`.

## Decisions made

- **Approved limits:**
  - documents are uploaded only up to 4 MB, because Vercel accepts about 4.5 MB per request;
  - document text defaults to 12,000 characters (`AI_ATTACHMENT_MAX_CHARS`, range 2,000–60,000), because Groq's on-demand limit is 7,000 input tokens per minute.
- **Per-person limits:** 20 requests per 10 minutes and 200 per UTC day. They fail closed (503), and Proposal calls don't count towards them.
- **Masking:** each sample is masked by what it looks like (emails, phones, IDs, name-like values). Person headings and lettered columns always show first letters only. Accepted trade-offs: place names like "Main Hall" get masked, and a single first name under a neutral heading still shows in full.
- **Attachment trust:** attachments are fenced as untrusted data on the last user message, in the orchestrator only. When text in a file asks for an action, the AI says a line was ignored and doesn't restate it.
- **exceljs advisories:** cleared with npm overrides (uuid, unzipper, archiver/glob). jszip 3.10.2 is a direct dependency. A webpack alias stops `@aws-sdk/client-s3` from being bundled.

## Problems solved

- Full-size documents (62k characters) failed on every provider: Groq 413 (TPM), Gemini 503, and OpenAI credit is exhausted. That's why the 12,000-character cap exists.
- `pdf.destroy` isn't a function in unpdf, so the code uses `destroy ?? cleanup`.
- The build failed on `@aws-sdk/client-s3` (unzipper optional import). Fixed with the alias in `next.config.js`.
- The eval caught the model repeating a planted password line. Fixed by tightening the prompt rule; the adversarial eval now passes 12/12.

## Current state

- **Verified:**
  - 402 unit tests, tsc, lint and build pass;
  - browser checks on TEST pass 29/29 (067a) and 6/6 (convergence);
  - the adversarial eval passes 12/12.
- **Evidence:** `specs/067-copilot-assistant/evidence/` and `verification.md`. Browser scripts are in the scratchpad: `v067.py`, `v067c.py`.
- **Leftover data and setup:**
  - TEST `ai_action_log` still holds `zz067-limit-check` rows (test data; can be deleted);
  - the main folder needs `npm install`, because the dependencies changed.
- **Unchanged from before:** the tester site `test.studio.bendie.app` serves branch `redesign` (TEST databases). Tester passwords are only in `~/.bendie-env/tester-passwords.txt`. Production is unchanged.

## Next session starts with

- The developer merges `067-copilot-assistant` (into `redesign`, then push so testers see it) when ready. Remind them to run `npm install` in the main folder.
- Then 067b (analysis answers on attachments) and 067c (the "Where this goes" sorter, which reuses 059 proposals and the 055 import preview). Each goes through `/speckit.specify` → plan → tasks → analyze → implement.
- The production runbook now has 6 migrations (`specs/062-rollout/runbook.md`).

## Open questions

- Whether to add a 'limit' refused reason: today the attachments route's user-limit refusal reaches the Copilot as "could not be read".
- Whether to delete the `zz067-limit-check` test rows on TEST.
- Carried over: re-run the 061 event-details proposal check when AI capacity allows. Rotate the AI and test service keys if being strict. Optionally mark the Preview secrets as Sensitive in Vercel and delete the local `.env.vercel`.
