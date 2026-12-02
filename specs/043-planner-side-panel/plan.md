# Plan: Planner editing in the side panel

| Part | Files |
|---|---|
| Switch | `src/components/portal/FormModal.tsx`: `FormPresentation` context (default `dialog`). `FormModal` picks `DialogFormModal` (today's body, unchanged) or `PanelFormModal` (`RightPanel.Portal`; dirty tracking as state; `useDirtyGuard(open && dirty)`; the Portal's own Escape/✕/scrim call the same discard check). |
| Where | `EventWorkspaceV2`: `<FormPresentation mode={plannerPage ? 'panel' : 'dialog'}>` around the page, where `plannerPage` = the active section's product is Planner, or the active v2 extra page is (Team & access). |

**Decisions**
- Opt-in by page context, not per form: one switch moves all 13 editors and keeps every form untouched (FR-004).
- Not the Bendie pages yet: their v2 versions already use inspectors; older v2 pages keep dialogs until migrated.

Constitution v2.0.0: ✅ brownfield (dialog path byte-identical; forms untouched) · ✅ no DB/API · ✅ existing panel and guard patterns.
