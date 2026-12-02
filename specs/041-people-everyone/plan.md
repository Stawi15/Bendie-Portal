# Plan: People — Everyone

| Part | Files |
|---|---|
| Domain (pure) | `src/lib/people/everyone.ts`: `buildEveryone(members, participants, logistics)` (exact lowercased email join; unlinked participants as own rows), `travelSummary`, `appAccessLabel`, filters and search, sort values. Tests `src/lib/people/everyone.test.ts`. |
| Loading | `src/lib/people/loadEveryone.ts` (client): members + contacts (today's query), Planner participants and logistics through today's routes; Planner failures degrade to `planner: { state: 'unavailable' \| 'error' }`. |
| Page | `src/components/people/EveryonePageV2.tsx`: `DataTable` + filters + `RightPanel` read-only inspector (`useRecordParam('person')`), links to owning pages via `sectionHref`. Route `src/app/portal/events/[eventId]/everyone/page.tsx` (v2; v1 note). |
| Navigation (v2 only) | `eventAreas.ts`: `V2_EXTRA_SECTIONS` (Everyone, area people, shared) inserted first in People by `v2Sections`; breadcrumbs resolve it by `activeSectionKey`. |

**Decisions**
- Planner access column → 042 (needs a new server list read of Planner permissions; it belongs with Team & access).
- Read-only: changes happen on the owning pages (doc 17).

Constitution v2.0.0: ✅ brownfield (no v1 change) · ✅ pure tested domain · ✅ no DB/API change · ✅ no new permissions (same reads, same RLS and route checks) · ✅ tokens/patterns · ✅ scope.
