# Implementation Plan: Agenda draft with Copilot (057a)

**Branch**: `057-agenda-drafts` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

## Parts
| Part | File | Notes |
|---|---|---|
| Checker (pure) | `src/lib/ai/agendaDraft.ts` (+ test) | `localDays(start, end, tz)`, `toLocalParts(iso, tz)`, `checkAgendaDraft(rows, { days, speakers, existing })` → `{ warnings: string[] }` (room/speaker overlaps incl. existing, outside days, end ≤ start, > 180 min without break/meal per day, unknown speakers); `draftPrompt`, `groundingText` |
| Route | `src/app/api/organizations/[organizationId]/ai-draft/route.ts` | POST JSON `{ kind: 'agenda', eventId, instructions, brief?, tz, columns, example }`: `orgGate` → event in this organisation (caller client) → dates required → `listAgenda` grounding → `limitCheck` → chain (Groq first: answers fit; falls back) with 055's `extractionTool` → `parseExtraction` → check → one repair round if needed → record (`draft:agenda`, both rounds' tokens) → `{ headers, rows, warnings, documentName: 'Copilot draft' }` |
| Import window | `CsvImportModal.tsx` | Optional prop `copilotDraft?: { kind: 'agenda'; eventId: string }`; fourth tab (with document availability); instructions textarea + "Add the brief" (056); result goes through the same path as a document with `origin: 'draft'` (banner wording, warnings list, no source column or Check marks) |
| Agenda page | `AgendaPageV2.tsx` | Passes `copilotDraft={{ kind: 'agenda', eventId }}` |

No migration, no new dependency.

## Constitution check (v2.0.0)
| Principle | Result |
|---|---|
| I Brownfield: v1 untouched; other import windows unchanged; writes through the agenda import | ✅ |
| II Architecture: grounding loaded on the server with the caller's rights (agenda module); checker pure | ✅ |
| III DB safety: read-only until the organiser imports | ✅ |
| IV Security: instructions and brief are data; speakers limited to the event's; usage recorded without text | ✅ |
| V UI: existing window patterns | ✅ |
| VI Scope: agenda only (run of show is 057b) | ✅ |
| VIII Verification: unit tests for the checker, live checks on the test Summit, walk-through | ✅ |
