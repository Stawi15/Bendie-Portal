# Plan: Organisation workspace

| Part | Files |
|---|---|
| 047a domain (pure) | `src/lib/org/home.ts`: `needsAttention`, `comingUp`, product filter (+ tests) |
| 047a activity | `src/lib/org/useOrgActivity.ts`: lifted verbatim from `OrganizationHome` (which then uses it) |
| 047a page | `src/components/org/OrgHomeV2.tsx`; `/portal` (v2 → Home; v1 → today's redirect); `/portal/bendie` and `/portal/planner` in v2 → Home with that product preselected |
| 047b / 047c | People + Teams tab; Library + Activity |

Constitution v2.0.0: ✅ brownfield (v1 untouched; shared logic lifted verbatim) · ✅ no DB/API change · ✅ readiness from the server · ✅ tokens.
