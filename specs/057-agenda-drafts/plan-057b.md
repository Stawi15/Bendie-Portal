# Implementation Plan: Run-of-show draft (057b)

| Part | File | Notes |
|---|---|---|
| Pure helpers | `src/lib/ai/runOfShowDraft.ts` (+ test) | `rosGroundingText`, `rosDraftPrompt`, `checkRunOfShowDraft(rows, { days, programme, existing })` → warnings; `dropExistingProduction` |
| Route | `ai-draft/route.ts` | `kind: 'production'`: `resolvePlannerEventAccess` → `resolveProductionCapability` (manage) → `listAgendaItems` (needs ≥ 1) + `listSessions` → same draft/check/repair flow as 057a; record `draft:production` |
| Import window | `CsvImportModal.tsx` | `copilotDraft.kind` `'agenda' | 'production'`: per-kind label, placeholder and messages; "Internal" line for production |
| Production page | `planner-production/page.tsx` | passes `copilotDraft={{ kind: 'production', eventId }}` |

Test data: five "ZZ057" programme items added to the test Planner event through the app's Planner Agenda API, removed through the app afterwards.
