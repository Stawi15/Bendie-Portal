# Implementation Plan: 071 Retire the old layout

**Branch**: `071-retire-old-layout` | **Date**: 2026-12-16 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/071-retire-old-layout/spec.md`, and the architect blueprint confirmed by the developer on 2026-12-16.

## Summary

Bendie Studio renders one layout, today's Studio 2.0 shell, for everyone. The work happens in two steps on this branch.

**Step 1: single layout.**
- The portal no longer reads the `studio_shell` cookie or `?shell=`, and `ShellContext` no longer carries a layout value.
- The Studio 2.0 switch is removed from the product: its provider, the send-back rule, the invitation banner, the admin column, the org-page card and the Settings row.
- User-facing text loses "Studio 2.0", "current layout" and "switch back".
- Browser-checked before step 2.

**Step 2: delete the v1 code.**
- `EventWorkspaceV1`, the 15 old page versions (14 `…PageV1` components and `DashboardV1`), `TopHeader`, `OrgSideNav` and `ManageModulesModal`.
- The v1 bodies inside pages and shared components, and whatever else becomes unused.
- The v1-only tests.
- Behaviour must not change.

No database change. The production runbook drops migration 1.

## Technical Context

**Language/Version**: TypeScript 5, React 19, Next.js 15 (App Router).

**Primary Dependencies**: Supabase JS (client reads), Sentry (`@sentry/nextjs`), the existing shell components (`AppShell`, `EventWorkspaceV2`, `OrgSidebar`, `HeaderParts`/`useHeaderModel`).

**Storage**: none changed. The `organization_studio2` table is no longer read or written by the app. It stays on TEST and is never created on production.

**Testing**: vitest (unit), `tsc --noEmit`, ESLint, `next build`, and the browser walk-through tool (`docs/bendie-revamp/tools/walkthrough.py`, Playwright) on the TEST server.

**Target Platform**: web (Vercel). The tester site test.studio.bendie.app is a preview of the `redesign` branch.

**Project Type**: web application (Next.js, client pages with Supabase, server routes).

**Performance Goals**: no regression. Each page load does one fewer Supabase read (the pilot switch).

**Constraints**:
- `/portal/*` must stay rendered per request (research R1).
- Build in the scratch worktree, never in the main folder.
- No production database writes.

**Scale/Scope**:
- About 75 files touched.
- About 5,000 lines removed: the 15 old page versions (about 4,150 lines), plus `EventWorkspaceV1`, `TopHeader`, `OrgSideNav`, `ManageModulesModal`, `Studio2Pilot`, `studio2Access`, `shellLayout` and the inline v1 bodies.

## Constitution Check

| Principle | Check | Status |
|---|---|---|
| I. Brownfield preservation | The removal is the approved spec's purpose. Every Studio 2.0 behaviour is preserved (FR-006, FR-007), and story 4 requires the before/after walk-throughs to match. | Pass |
| II. Architecture boundaries | No new modules. Domain modules (`src/lib/content/*`, `speakers.ts`, `agenda.ts`) lose one caller each and stay. `useEventWorkspace` stays the single source of availability decisions. | Pass |
| III. Database safety | No migration. The TEST table is untouched; production never gets it (runbook edit). | Pass |
| IV. Security | Removing a client read of `organization_studio2` reduces surface. RLS and permissions are unchanged. No secrets involved. | Pass |
| V. UI consistency | The UI kept is the existing Studio 2.0 UI. `/imprint` retires the v1 patterns from `context/ui-registry.md`. | Pass |
| VI. Scope discipline | Unconverted pages are not redesigned, and the TEST table is not dropped. A Sentry tag change is included only because the layout tag becomes meaningless (R5). | Pass |
| VII. Documentation | Runbook, session guide, architecture, tracker and UI registry (FR-009, FR-010). | Pass |
| VIII. Verification | tsc, vitest, ESLint, build, and walk-throughs after each step. | Pass |
| IX. Spec Kit + JSM | spec, plan and tasks are authoritative. `/review` and `/speckit-converge` come after implement. | Pass |

Re-checked after design: no change.

## Project Structure

### Documentation (this feature)

```text
specs/071-retire-old-layout/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R8
├── data-model.md        # no data changes; what stops being read
├── contracts/
│   └── single-layout.md # what renders where, what's removed, what must stay
├── quickstart.md        # checks and walk-throughs
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

**Step 1: single layout, switch removal and text**

```text
src/app/portal/layout.tsx                 # no cookie read; force per-request rendering (R1)
src/components/shell/PortalShell.tsx      # always AppShell; drop Studio2AccessProvider, Studio2Guard, ShellQueryOverride, Studio2Invite
src/components/shell/ShellContext.tsx     # nav drawer state only (no shell, no switchShell, no ShellQueryOverride)
src/components/shell/Studio2Pilot.tsx     # deleted (Guard, Invite, PilotCard)
src/components/shell/ShellToggle.tsx      # deleted; HeaderParts drops it from the account menu
src/lib/studio2Access.tsx, studio2Rules.ts(+test), shellLayout.ts(+test)   # deleted
src/components/shell/SentryTags.tsx, src/lib/sentryScrub.ts(+test), src/instrumentation-client.ts  # drop the studio_layout tag; keep studio_org and studio_page (R5)
src/app/portal/admin/organisations/page.tsx            # no Studio 2.0 column or read; tour anchor moves to the Copilot column
src/app/portal/admin/organisations/[organizationId]/page.tsx  # Copilot card only
src/components/settings/OrgFeaturesSettings.tsx        # "Copilot" only; no organization_studio2 read
src/lib/tours/tours.ts                    # "Welcome to Bendie Studio" / "Take the tour"; no "Switch back" step; platform tour text (R6)
src/components/copilot/CopilotOrgCard.tsx # "…in event pages" (no "Studio 2.0")
src/app/portal/events/[eventId]/{everyone,team-access,run-of-show,modules}/page.tsx  # drop the "In the current layout…" notes
```

In step 1, `useShell()` callers that still read `shell` get the constant `'v2'` from a temporary `shell: 'v2' as const` field (R2), so step 1 stays small and checkable.

**Step 2: delete v1 code**

```text
src/app/portal/events/[eventId]/layout.tsx       # EventWorkspaceV2 only
src/components/shell/EventWorkspaceV1.tsx        # deleted
src/components/**/…PageV1.tsx (16), overview/DashboardV1.tsx  # deleted
src/components/portal/{TopHeader,OrgSideNav,ManageModulesModal}.tsx  # deleted (R3)
34 pages + CsvImportModal, EventsOverviewPanel, NextMilestoneCard, CreateEventModal  # v1 branches removed; shell field removed from ShellContext
components left without a caller (e.g. OrganizationHome, v1-only EventWorkspaceParts) # deleted after a reference check (R3)
```

**Docs and tools**

```text
specs/062-rollout/runbook.md        # migration 1 removed, rest renumbered 1–5 with "(was N)"; §1, §4, §5 and Rollback rewritten for one layout (R7)
specs/049-pilot/session-guide.md    # single-layout sessions compared with the v1 baselines (R7)
context/architecture.md, context/progress-tracker.md, context/ui-registry.md (/imprint)
docs/bendie-revamp/tools/seed_demo_org.py  # stop writing organization_studio2
docs/bendie-revamp/tools/{walkthrough,baseline}.py  # the studio_shell cookie is harmless; walkthrough drops it, baseline.py keeps it (it measured v1 history)
```

**Structure Decision**: this is a removal inside the existing Next.js app. No new directories or modules.

## Complexity Tracking

No constitution violations to justify.
