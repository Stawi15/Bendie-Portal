# Plan: Run of show

| Part | Files |
|---|---|
| Shared logic | `src/lib/planner/usePlannerAgenda.ts`, `usePlannerProduction.ts`: state, load, open/close, submit, delete moved verbatim from the two pages (checked: every original logic line present; only imports differ) |
| Timeline (pure) | `src/lib/planner/runOfShow.ts`: `buildRunOfShow` (days, time order, parallel nesting, internal flag, layer filter, search) + tests |
| Page | `src/components/planner/RunOfShowPageV2.tsx`; route `run-of-show/page.tsx` (v2; v1 note) |
| Navigation | `V2_EXTRA_SECTIONS` "Run of show" (Programme, showWith planner-agenda); `V2_MERGED` planner-agenda / planner-production → run-of-show; breadcrumbs resolve extra hosts |

**Decision (developer, 2026-12-03):** one timeline, two layers; no guessed links.
