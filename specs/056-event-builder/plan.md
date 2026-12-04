# Implementation Plan: Event builder

**Branch**: `056-event-builder` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

## Parts
| Part | File | Notes |
|---|---|---|
| Pure helpers | `src/lib/ai/eventBrief.ts` (+ test) | `briefTool(modules)`, `briefPrompt(modules)`, `parseBrief(args, text, optionalKeys)` → `EventDraft` `{ name, startDate, endDate, location, timeZone, product, modules[], counts, notes }` where each field is `{ value, status: 'found'|'suggested'|'needs_you', quote?, reason? }`; dates checked with 055's `dateFound` (exported), location/name with `normaliseForMatch`, time zone with `isValidTimeZone` |
| Route | `src/app/api/organizations/[organizationId]/ai-brief/route.ts` | POST multipart (file or text): auth → switch → limit → `documentText`/`capText` → chain (prefer Gemini, `requireTool`) → `parseBrief` → record (`brief:new-event`) → `{ draft, text, documentName, truncated }`. Errors as 055 |
| Brief store | `src/lib/ai/briefStore.ts` | sessionStorage `bendie.brief.<eventId>` `{ text, documentName, counts, savedAt }`; read/save/forget; never throws |
| Create window | `src/components/portal/CreateEventModal.tsx` | Model gains `organizationId`, `prefill(values)` (only fields still empty or last set by a prefill) and `setBrief(brief)`; after a successful create (v2), the brief is saved for the new event |
| Sheet | `src/components/org/CreateEventSheetV2.tsx` + `src/components/org/BriefPanel.tsx` | Brief box above the fields (only when available: `useDocumentImportAvailable`); markers under fields (`BriefMarker`) |
| Overview card | `src/components/overview/BriefCard.tsx` in `OverviewV2` | "From your brief": counts with links (speakers → `facilitators`, sessions → `agenda`, FAQs → `faqs`, sponsors → `expo`, attendees → `members`), how-to line, Dismiss |
| Import window | `CsvImportModal.tsx` | In "Read a document": "Use the brief from creating this event" when one is kept for this event |

No migration; no new dependency.

## Constitution check (v2.0.0)
| Principle | Result |
|---|---|
| I Brownfield: v1 untouched; the sheet's manual path unchanged; creation through the existing route | ✅ |
| II Architecture: server reads and checks; the browser only fills its own form | ✅ |
| III DB safety: no schema change; draft only | ✅ |
| IV Security: brief is untrusted data (prompt + checks); nothing stored on the server; session storage only in the tab | ✅ |
| V UI: existing sheet patterns, tokens, status colours with text | ✅ |
| VI Scope: no generated content, no one-click apply | ✅ |
| VIII Verification: unit tests, browser checks with synthetic briefs, walk-through | ✅ |
