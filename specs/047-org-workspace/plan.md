# Plan: Organisation workspace

| Part | Files |
|---|---|
| 047a domain (pure) | `src/lib/org/home.ts`: `needsAttention`, `comingUp`, product filter (+ tests) |
| 047a activity | `src/lib/org/useOrgActivity.ts`: lifted verbatim from `OrganizationHome` (which then uses it) |
| 047a page | `src/components/org/OrgHomeV2.tsx`; `/portal` (v2 → Home; v1 → today's redirect); `/portal/bendie` and `/portal/planner` in v2 → Home with that product preselected |
| 047b / 047c | People + Teams tab; Library + Activity |

Constitution v2.0.0: ✅ brownfield (v1 untouched; shared logic lifted verbatim) · ✅ no DB/API change · ✅ readiness from the server · ✅ tokens.

## 047b
- `src/components/org/PeopleTabsV2.tsx`: link tabs (`nav`, `aria-current="page"`), styled like FilterTabs.
- `src/lib/org/useTeamsAdmin.ts`: "can manage teams" check and delete, lifted verbatim from `teams/page.tsx` and used by both layouts.
- `src/components/org/TeamsPageV2.tsx`: DataTable; reuses CreateTeamModal and TeamMembersModal.
- `people/page.tsx`: renders the tabs in v2 above today's content. `teams/page.tsx`: v2 → TeamsPageV2.
- `OrgSidebar.tsx` (v2 only): drop the Teams child; People is active on `/portal/teams`.

## 047c
- `src/lib/org/useOrgAssets.ts` and `src/lib/org/useOrgActivityLog.ts`: the pages' state and reads, lifted verbatim. The one addition to each is `loadFailed`, so Studio 2.0 can show an error; the current pages ignore it.
- `src/lib/org/format.ts`: `formatSize`, moved verbatim.
- `src/components/org/LibraryPageV2.tsx` uses MediaGrid (037). `src/components/org/ActivityPageV2.tsx` uses DataTable.Filter, Loading, Error and Empty.
- The routes switch on `useShell().shell`.
