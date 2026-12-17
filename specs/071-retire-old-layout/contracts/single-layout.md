# Contract: one layout (071)

## Rendering

| Route | Renders (everyone, any cookie, any `?shell=`) |
|---|---|
| `/portal` (organisation has a product) | `AppShell` + `OrgSidebar` + `OrgHomeV2` |
| `/portal` (no product) | redirect to `/portal/no-product` (as today) |
| `/portal/bendie`, `/portal/planner` | `OrgHomeV2` with that product selected; paused and unavailable products handled as today |
| Other org pages (People, Teams, Library, Activity, Settings, Bin, Events lists, Platform) | inside `AppShell` + `OrgSidebar` + `ShellCanvas`, with their Studio 2.0 body where one exists |
| `/portal/events/[eventId]/*` | `EventWorkspaceV2`; each page's Studio 2.0 version; unconverted pages unchanged |

## `ShellContext` (after step 2)

```ts
type ShellContextValue = {
  navOpen: boolean;
  openNav: () => void;
  closeNav: () => void;
  menuButtonRef: React.RefObject<HTMLButtonElement | null>;
};
```

No `shell` and no `switchShell`. During step 1 only, there is a constant `shell: 'v2'` (research R2).

## Removed (must have no remaining importers)

- `src/lib/shellLayout.ts`, `src/lib/studio2Access.tsx`, `src/lib/studio2Rules.ts` and their tests
- `src/components/shell/ShellToggle.tsx`, `src/components/shell/Studio2Pilot.tsx`, `src/components/shell/EventWorkspaceV1.tsx`
- `src/components/portal/TopHeader.tsx`, `src/components/portal/OrgSideNav.tsx`, `src/components/portal/ManageModulesModal.tsx`
- the 16 `…PageV1.tsx` components and `overview/DashboardV1.tsx`
- any other component that loses its last caller (research R3)
- `sentryScrub.ts`: `layoutFromCookie`; `studioTags` drops the layout field

## Must stay unchanged

- `organization_ai` reads and writes, `CopilotOrgCard` behaviour, and every AI route
- Permissions, availability and redirects decided by `useEventWorkspace`
- Unconverted pages (spec Context)
- Domain modules under `src/lib/` used by Studio 2.0 pages

## Text (user-facing)

No rendered string contains "Studio 2.0", "current layout", "new layout", "switch back" or "Try the new layout" (spec SC-002). The new strings are listed in research R6.
