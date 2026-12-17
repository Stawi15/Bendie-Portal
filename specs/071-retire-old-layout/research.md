# Research: 071 Retire the old layout

## R1. Keep `/portal/*` rendered per request

- **Decision:** `src/app/portal/layout.tsx` stops reading cookies and exports `dynamic = 'force-dynamic'`.
- **Rationale:** the cookie read is the only thing that makes `/portal/*` render per request (030 research R3). Without it, `next build` would try to prerender client pages that call `useSearchParams()` outside a Suspense boundary, and either fail or change behaviour. `force-dynamic` keeps today's rendering exactly. The portal is behind sign-in, so static prerendering gives nothing.
- **Alternatives considered:**
  - **Let pages become static:** risks build failures, and changes behaviour on pages that read the URL.
  - **Keep a dummy cookie read:** obscure.

## R2. Step 1 keeps a constant layout value

- **Decision:** in step 1, `ShellContext` exposes `shell: 'v2'` as a constant, and `switchShell` and `ShellQueryOverride` are removed. Pages that branch on `shell` are left alone until step 2, which removes the field and every branch.
- **Rationale:** step 1 can then be browser-checked on its own (spec Story 4), with a small diff touching about 20 files, and step 2 is a purely mechanical deletion that can be compared against step 1's walk-through.
- **Alternative considered:** do everything at once. That's one huge diff with no checkpoint, against the developer's decision.

## R3. What counts as "v1-only" and gets deleted

These are deleted in step 2:

| Kind | Items |
|---|---|
| Layout and navigation | `EventWorkspaceV1`, `TopHeader`, `OrgSideNav`, `ManageModulesModal` (its only caller is `EventWorkspaceV1`) |
| Old page versions | the 16 `…PageV1` components: Agenda, Emergency, Expo, FAQs, Info centre, News, Event photos, Files, Gallery, Basics, Hero, Terminology, Theme, Speakers, plus `DashboardV1` |
| Inline v1 bodies | in the org pages (People, Teams, Library, Activity, the Bendie and Planner product homes and the `/portal` redirect) and in the event pages that branch inside (Attendees, Attendee travel, Planner People, Tasks, Checklist, Vendors, Logistics, Planner overview) |

- **Rule for anything else:** a component, hook or helper is deleted only when nothing imports it any more. This is checked by `tsc` plus a reference search after the branches are removed. Examples: `OrganizationHome`, and parts of `EventWorkspaceParts` used only by v1.
- **Shared modules stay**, because v2 uses them: `useHeaderModel`, `HeaderParts`, `orgNav.ts`, `useEventWorkspace`, `EventWorkspaceParts` (v2 uses `EventStepNav`, the gate and the loading/denied states), and the domain modules.
- **Rationale:** these were mapped in the 2026-12-16 parity audit and the plan inventory. Using the reference check stops us deleting something v2 still needs.

## R4. Tour identity

- **Decision:** keep the internal tour id `studio2` and the storage prefix, so progress already saved in testers' browsers still applies. Change only the visible text:
  - title "Welcome to Bendie Studio", replay label "Take the tour";
  - first step "Welcome to Bendie Studio", with body "A one-minute look around…";
  - drop the "Switch back any time" step.
- **Rationale:** the id is never shown to users, and renaming it would replay the tour for everyone who finished it.

## R5. Sentry tags

- **Decision:** drop the `studio_layout` tag, from `SentryTags`, `studioTags()`, `layoutFromCookie()` and the initial scope in `instrumentation-client.ts`. Keep `studio_org` and `studio_page`.
- **Rationale:** with one layout the tag always says the same thing. The runbook still filters by `studio_org`.
- **Alternative considered:** keep the tag fixed at `v2`. That's noise.

## R6. User-facing text

| Where | Today | After |
|---|---|---|
| Tour (everyone) | "What's new in Studio 2.0" / "Take the Studio 2.0 tour" / "Welcome to Studio 2.0" / "Switch back any time" | "Welcome to Bendie Studio" / "Take the tour" / "Welcome to Bendie Studio" / (step removed) |
| Platform tour | "Studio 2.0 and the Copilot at a glance"; "Studio 2.0 lets this organisation's members switch layouts; the Copilot…" | "The Copilot at a glance"; "The Copilot adds the assistant to this organisation's event pages. Changes apply straight away." |
| Organisations list intro | "…and whether Studio 2.0 and the Copilot are on." | "…and whether the Copilot is on." |
| Settings heading (admin and read-only) | "Studio 2.0 and Copilot" | "Copilot" |
| Copilot card | "…ask the Copilot in Studio 2.0 event pages" | "…ask the Copilot in their event pages" |
| Everyone / Team & access / Run of show / Modules | "This page is part of Studio 2.0. In the current layout…" | note removed; the page renders as in Studio 2.0 |
| Account menu | "Try the new layout" / "Back to the current layout" | removed |
| Org Home | "Studio 2.0 is ready for …" invitation | removed |

The step 1 walk-through searches every page for the strings in SC-002.

## R7. Runbook and session guide

**Runbook** (`specs/062-rollout/runbook.md`):
- Remove migration 1 and renumber the rest 1–5, each marked "(was 2)" to "(was 6)" so older notes that say "migration 6" can still be followed.
- **§1:** after deploying, everyone sees Bendie Studio.
- **§4:** the smoke test checks the single layout and the Copilot card. There's no switch to test.
- **§5:** "Turn it on for the friendly client" covers the Copilot only.
- **Rollback:** no per-organisation layout rollback. Redeploy the previous `main`.

**Session guide** (`specs/049-pilot/session-guide.md`): the current layout no longer exists, so the A/B swap goes. Sessions time each task once in Bendie Studio and compare with the v1 baselines in `docs/bendie-revamp/baselines/`, which are the old-layout times already recorded. The two ratings are asked once.

## R8. Behaviour kept where the two layouts differed (FR-007)

| Area | Kept (Studio 2.0 behaviour) |
|---|---|
| `/portal` root | Shows Home (`OrgHomeV2`) when the organisation has a product, instead of redirecting to `/portal/bendie` or `/portal/planner`. With no product: `/portal/no-product` as today. |
| `/portal/bendie`, `/portal/planner` | `OrgHomeV2` with that product selected. |
| Import windows | "Read a document" is offered where the Copilot is on, as in v2. |
| Event lists, Next milestone | Readiness headline instead of "N of 8". |
| Create event | Modules & visibility wording; Guided build turned on; the brief kept for the Overview. |
| Attendees, Attendee travel | Export button. |
| Planner People | Team & access link goes to the Team & access page. |
| Planner overview | "Open Team & access" link instead of the inline panel. |
| Planner tables | The v2 tables (People, Tasks, Checklist, Vendors, Flights, Hotels, Ground transport board). |
| Theme and Hero addresses | Show App appearance (already true in v2). |
