# Plan: Modules, visibility and Event details (Setup part 1)

| Part | Files |
|---|---|
| Domain module | `src/lib/setup/modulesVisibility.ts` (pure): the module→app mapping (FR-003) and the app rule in words; app-only items (Feedback, Chats); event statuses with plain meanings; `initialVisibility` (from the event row and products, using `isSectionShownByModules`); `nextModuleList` (same rule as `ManageModulesModal`: keeps other products' choices, adds markers); `describeChanges` (summary lines: Studio, app, readiness severity before/after using `SECTION_CHECKS`/`ALWAYS_RECOMMENDED`, status); `buildVisibilityPatch` (only changed columns). Plus `src/lib/setup/audiencePresets.ts` (pure): the §1f presets, `matchPreset`, `applyPreset`, the effect lines for each field. Tests: `src/lib/setup/setup.test.ts`. |
| Modules & visibility (v2) | `src/app/portal/events/[eventId]/modules/page.tsx` → `src/components/setup/ModulesVisibilityPageV2.tsx`. The event row is read like Basics does; status from `GET /api/events/[id]/readiness` (034). One update with `.select('id')`; zero rows → today's permission message; `patchCurrentEvent` updates the sidebar. `useDirtyGuard`. A status change asks first (`useConfirm`). In v1 the route shows a short note with a link to Basics (v1 keeps the dialog). |
| Event details (v2) | `basics/page.tsx` becomes the layout switch: `src/components/setup/BasicsPageV1.tsx` (today's page, verbatim) and `EventDetailsPageV2.tsx` (Event; When and where with today's time-zone logic; Who's coming with presets). It writes only the fields it owns (it no longer writes `status`, `disabled_menu_items` or `chat_enabled`, which belong to Modules & visibility), so the two pages never overwrite each other. After saving: "Saved — next: App appearance" (link to Hero). |
| Journey | `EventSidebar` (v2): "Manage modules" becomes a link to `/modules` ("Modules & visibility"); `EventWorkspaceV2` stops mounting the dialog. v1 unchanged. |

**Decisions**
- No new API route: the page writes `events` from the client, exactly as Basics and the dialog do (same RLS).
- Status lives on Modules & visibility in v2 (US2). Event details shows the status read-only, with a link.
- A route outside `EVENT_SECTIONS` gets no redirect from `useEventWorkspace` (checked: `activeSection` is undefined, no entry product), so no workspace change is needed.
- Modules without an app switch say "No separate app switch" (only the rules that are documented in §1e are worded more specifically).

Constitution v2.0.0: ✅ brownfield (v1 verbatim) · ✅ domain modules, pure and tested · ✅ no DB change · ✅ no new permissions · ✅ tokens and badges · ✅ scope.
