# Plan: 048 Guided journey

| Part | What |
|---|---|
| 048a | Guided build in the event sidebar |
| 048b / 048c / 048d | Create sheet; export; palette (planned after 048a) |

## 048a
- `src/lib/readiness/useEventReadiness.ts`: the readiness fetch lifted verbatim from `ReadinessPanel` (`report`, `state`, `load`), used by the panel and the checklist. Same endpoint: `GET /api/events/[id]/readiness`, computed as the signed-in person.
- `src/lib/guided/steps.ts` (pure, unit-tested):
  - `buildSteps(report)`: steps from results. Each result is placed by its fix section first, then by its area. Sections are mapped to Studio 2.0 pages with `v2ActiveKey` (theme → App appearance, Planner agenda/production → Run of show).
  - `currentStepId(steps, activeKey)`.
  - `guidedDefault({ isCreator, headline })`.
  - `guidedStorageKey(userId, eventId)`.
- `src/components/shell/GuidedBuild.tsx`: the switch and the step list, reusing the shell item classes, so the collapsed sidebar keeps working.
- `EventSidebar.tsx` (Studio 2.0 only): renders GuidedBuild when on, and the area menu otherwise.
- Storage: localStorage per person and event, read and written in try/catch. No database change.

## 048b
- `CreateEventModal` keeps every piece of state and the create call. In Studio 2.0 it renders `CreateEventSheetV2` with that state.
- `handleSave` takes an optional `{ modulesSkipped }`, which the sheet passes. Without it, today's behaviour is unchanged.
- After the read-back, Studio 2.0 stores Guided build "on" for the new event (`guidedStorageKey`).
- `PRODUCT_OPTIONS` moved to `src/lib/createEventOptions.ts`, so the sheet and the dialog don't import each other.
- `PortalShell`: ShellProvider now wraps CreateEventProvider.

## 048c
- `src/lib/export/table.ts`: `safeCell`, `sanitizeTable`, `exportFileName`, `downloadTable`. CSV reuses `downloadCsv`; Excel uses a dynamic `exceljs` import (already a dependency); `downloadBlob` is now exported from csvImport.
- `src/lib/export/lists.ts`: pure builders `attendeesTable`, `speakersTable`, `sessionsTable` and `travelTable`, plus `loadTravelRows` (the event's travel rows and attendee names). Unit-tested.
- `src/components/data/ExportButton.tsx`: a disclosure with Excel and CSV.
- Wired into SpeakersPageV2, AgendaPageV2, and the members and attendee-travel pages (Studio 2.0 only; the current layout's markup is unchanged).

## 048d
- `src/lib/palette/items.ts` (pure, tested): organisation and event destinations (`v2Sections`), event actions, unavailable notes, scoring and ranking, and Recent helpers.
- `src/components/shell/CommandPalette.tsx`:
  - `PaletteProvider` in AppShell: ⌘K, Recent tracking, and the event source;
  - `usePaletteEventSource`, called by EventWorkspaceV2;
  - `PaletteTrigger`;
  - the palette dialog, which uses `useSheetBehaviour` for focus and Escape;
  - the record search (debounced ilike reads with wildcards stripped).
- `HeaderActions` takes an optional `search` element. Studio 2.0 passes the trigger; the current layout passes nothing, so nothing changes there. The header model now also returns `events`.
