# UI Registry

Living document. Updated after every component is built or changed (run the `imprint` skill). Read this before building any new component — match existing patterns exactly before inventing new ones.

This baseline was seeded on 2026-08-19 by reading the real, currently-shipped components directly (not by guessing from the design docs) — it reflects what's actually in the codebase today, not an aspiration.

---

## How to Use

1. Check if a similar component already exists here.
2. If yes — match its exact classes.
3. If no — build it following `ui-rules.md` and `ui-tokens.md`, then add it here.

After building or materially changing any component, update this file with the component name, file path, and exact classes used. Run `/imprint [filepath]` to do this automatically.

---

## Components

### Layout

#### EventLayout (event tab bar)

> **Retired in 071 (2026-12-17):** the old layout's event area tab bar, steps and floating Next went with `EventWorkspaceV1`. Use the event sidebar and canvas in **Studio 2.0 App Shell (Feature 030)**, rendered by `EventWorkspaceV2` from `useEventWorkspace()`. The text below is design history; don't build from it.
- **Feature 016 navigation hierarchy (pass 18), superseding the pill row, the child tab row and the floating Next described below:** four visually distinct levels.
  1. **Event areas:** `<nav aria-label="Event areas">`. Flat text links with a `border-b-2` underline on the active area (`border-on-surface`, or `border-orange-600` for Planner areas), no pills and no numbers, because it's non-linear navigation. It keeps the scroll-chevron overflow affordance. A small "Planner" divider appears on Both events. Below `md` it becomes a native `<select>` ("Event area") that navigates on change.
  2. **Current area:** `<section>` with the area name (`text-xs font-bold uppercase`, primary or orange), one-line `EVENT_GROUP_DESCRIPTIONS` copy, and, for areas with 2+ visible pages, "Step X of N" plus a numbered, connected stepper (`<nav aria-label="{Area} pages">`). Step states: current = `bg-primary text-white` + `aria-current="page"`; previous = `border-2 border-primary/60`; upcoming = `border-2 border-outline-variant`. There are **never checkmarks**, because there's no completion data here. Below `sm`, only the current step shows its label. Single-page areas show context only; the Overview hub on a Both event shows plain links.
  3. **Page content.**
  4. **Previous / Next:** an in-flow footer `<nav aria-label="Previous and next page">` (`btn-secondary` / `btn-primary`) with real destination names, naming the area when it crosses one ("Content — News Feed"). Hidden on the Dashboard.
- **One canonical journey:** `groupedVisibleSections` (already filtered for product availability, Planner capabilities and module selection; Overview first, all-shared areas last), flattened minus the Overview hub. Area row, stepper and Previous/Next all derive from it and from `pathname`; there's no selected-tab state.
- **File:** `src/app/portal/events/[eventId]/layout.tsx`
- **Key Classes:** root `flex flex-col h-full`; header block (breadcrumb + title + status pill + tab bar) is `flex-shrink-0`, a plain static sibling — **not** `sticky`, no scroll-related classes at all; breadcrumb link `flex items-center gap-1 text-xs text-on-surface-variant hover:text-primary mb-1`; event title `font-headline-lg text-headline-lg text-on-surface truncate`; status pill `px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider` (color from `EVENT_STATUS_PILL_CLASSES`); tab row `relative flex items-center gap-1 border-b border-outline-variant`; scroll buttons `flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors` with `chevron_left`/`chevron_right` icons, rendered only when scrollable in that direction; `<nav>` itself `flex gap-6 overflow-x-auto custom-scrollbar flex-1 min-w-0`; tab link `pb-3 pt-1 text-label-sm font-label-sm border-b-2` — active: `border-primary text-primary font-bold`, inactive: `border-transparent text-on-surface-variant hover:text-on-surface`; **the per-tab content region is its own scroll container**: `flex-1 min-h-0 min-w-0 overflow-y-auto custom-scrollbar pt-lg` wrapping `{children}`; floating next-button `fixed bottom-6 right-6 z-30` wrapping `btn-primary shadow-lg`
- **Pattern notes:** Single source of truth for the tab order is `EVENT_SECTIONS` in `eventSectionMeta.ts` — this component only renders it, never hardcode the tab list here. Added 2026-08-20 to fix a real bug: with 21 tabs the bar overflowed the viewport with no visual hint more tabs existed (`overflow-x-auto` alone gives no affordance). Scroll position is tracked via a `scroll`/`resize`-listening effect on a `navRef` (`el.scrollLeft > 4` / `el.scrollLeft + el.clientWidth < el.scrollWidth - 4`) to conditionally show each chevron; clicking one calls `navRef.current.scrollBy({ left: ±240, behavior: 'smooth' })`. Each tab `<Link>` carries `data-active={active}`; a separate effect keyed on `pathname` calls `scrollIntoView({ behavior: 'smooth', inline: 'nearest' })` on the `[data-active="true"]` element so deep-linking to a tab scrolled out of view still reveals it. If the tab count grows further, this pattern needs no changes — it's driven by actual overflow, not a hardcoded count.
  **Scroll architecture, superseded twice on 2026-08-20 before landing here:** first tried `sticky top-0` on just the tab row, then on the whole header, then patched a padding-gap leak with a negative-margin trick (`-mt-4 sm:-mt-gutter pt-4 sm:pt-gutter`) — all three were verified to compile correctly in the actual generated CSS, but the leak (scrolled-past content visible in a strip above the header) persisted anyway, meaning the sticky-offset behavior in the running app didn't match the reasoned-through CSS spec behavior closely enough to trust further sticky tuning. Replaced with a structurally unambiguous fix instead: the header is a **regular flex sibling**, not layered via `position: sticky` over shared scrolled content at all — it and the scroll region are both direct children of this component's `flex flex-col h-full` root, so there is no shared scroll box for anything to leak through, full stop. This root's `h-full` resolves against `<main>`'s definite flex-computed height (see Portal App Shell), so `<main>`'s own `overflow-y-auto` never actually triggers on event routes — the inner `flex-1 min-h-0 overflow-y-auto` region is the only thing that scrolls. `min-h-0` on that region is required — flex items default to `min-height: auto`, which would otherwise let it grow to its content's height and defeat `flex-1`'s "only take the remaining space" intent, the vertical analogue of the `min-w-0` overflow fix documented under Portal App Shell. **If a similar "pinned header, scrolling content below it" need comes up elsewhere, prefer this sibling-flex-regions structure over `position: sticky` inside a padded scroll container** — sticky's exact behavior against ancestor padding proved unreliable here even after two correctly-compiled attempts at fixing it.

### Section Chrome

#### SectionHeader
- **File:** `src/components/portal/SectionHeader.tsx`
- **Key Classes:** `flex items-start gap-4` wrapper; title `font-headline-md text-headline-md text-on-surface`; description `text-body-sm font-body-sm text-on-surface-variant mt-1`
- **Pattern notes:** Takes `sectionKey` (looked up in `eventSectionMeta.ts`) and an optional `desc` override for dynamic content like a live count. Every event-section page opens with this, wrapped in `mb-6`.

#### SectionIconBadge
- **File:** `src/components/portal/SectionIconBadge.tsx`
- **Key Classes:** `flex items-center justify-center rounded-xl flex-shrink-0` with `bg`/`fg` passed in per section (from `eventSectionMeta.ts`), default 44×44px, Material Symbols icon sized at 50% of the badge.

### Org Chrome

#### Portal App Shell

> **Retired in 071 (2026-12-17):** `src/app/portal/layout.tsx` now only renders `PortalShell` (and is `force-dynamic`); the frame is `AppShell`. See **Studio 2.0 App Shell (Feature 030)**. The text below is design history; don't build from it.
- **File:** `src/app/portal/layout.tsx`
- **Key Classes:** root `h-screen overflow-hidden bg-background lg:flex`; content column `flex flex-col h-full min-w-0 lg:flex-1`; `<main>` is the **only** scroll container: `flex-1 min-w-0 overflow-y-auto custom-scrollbar p-4 sm:p-gutter`.
- **Pattern notes:** Fixed 2026-08-20 — the previous shell made `OrgSideNav` `position: fixed` (out of flow, so it never actually occupied space in the `lg:flex` row) while sizing the content column with `lg:flex-1 lg:ml-[280px]`. Since a fixed sibling doesn't reduce a flex container's available width, the content column computed at ~100% width and was then shifted an *additional* 280px right by the margin — a real, silent ~280px horizontal overflow, masked by `overflow-x-hidden` on `<body>` in `src/app/layout.tsx` (also removed as part of this fix — masking the symptom instead of fixing the cause was itself the bug). The correct shape: the sidebar is a genuine flex sibling on desktop now (see `OrgSideNav` below), so `lg:flex-1 min-w-0` on the content column gets the actually-correct remaining width from flexbox itself — no manual margin arithmetic. `min-w-0` must stay on both the content column and `<main>`; without it, any child with intrinsic width demands (a table, a nowrap row) re-triggers the same class of overflow bug. This shell is shared by **every** `/portal/*` route — never patch an individual page for a layout-level overflow, fix it here.

#### OrgSideNav

> **Retired in 071 (2026-12-17):** deleted. Use `OrgSidebar` in **Studio 2.0 App Shell (Feature 030)**; its items come from `src/lib/orgNav.ts`. The text below is design history; don't build from it.
- **File:** `src/components/portal/OrgSideNav.tsx`
- **Hover/focus-expand rail (Feature 016 pass 16; supersedes pass 15's arrow toggle and localStorage preference, both removed):** on hover-capable desktops (Tailwind `desk` screen = `(min-width:1024px) and (hover:hover) and (pointer:fine)`), the `<aside>` is a fixed 72px rail in the layout (`desk:relative desk:z-40 desk:w-[72px]`). Its child `.sidebar-panel` is absolutely positioned and widens to 280px **over** the content on `:hover` or `:has(:focus-visible)` (pure CSS in `globals.css`, no JS). Hover intent comes from `transition-delay`: 120ms to expand, 250ms to collapse. `.sidebar-label` fades in after the width. The page never reflows on hover, since the layout only ever reserves 72px. Icons sit on a fixed 36px centre line in both states (brand `px-4` + 40px logo; items `px-3` nav + `px-3` item + 24px icon). No tooltips (hover already expands); every item has a permanent `aria-label` and the active one has `aria-current="page"`. Below `desk` (phones **and touch tablets of any width**), the unchanged off-canvas drawer, opened by TopHeader's menu button (`desk:hidden`).
- **Key Classes:** aside: `fixed inset-y-0 left-0 z-50 w-[280px] transform transition-transform` (drawer) / `desk:relative desk:z-40 desk:w-[72px] desk:translate-x-0`; panel: `sidebar-panel h-full w-full bg-surface-container-lowest border-r border-outline-variant flex flex-col py-6`; items `rounded-xl px-3 py-3` (pass 21: a rounded tile when collapsed, an inset rounded row when expanded, no left bar); active `bg-primary/10 text-primary font-semibold`; idle `text-on-surface-variant hover:bg-on-surface/[0.05]` (neutral hover, never looks active); inset focus ring. Product-neutral (global navigation) — never orange in Planner
- **Pattern notes:** Org-level nav items are hardcoded in-component (`NAV_ITEMS`), unlike the event tab bar which reads from `eventSectionMeta.ts`. The drawer is controlled by an `open`/`onClose` prop pair owned by the portal layout. The app shell uses `desk:` (not `lg:`) for `flex` / `flex-1` / the menu button, so touch tablets get the drawer. Don't put hover-expand state in React: CSS keeps hover free of re-renders.

#### TopHeader

> **Retired in 071 (2026-12-17):** deleted. Use the `AppShell` top bar (search, activity, settings, account, New event), built from `useHeaderModel()` and `HeaderParts`. The text below is design history; don't build from it.
- **File:** `src/components/portal/TopHeader.tsx`
- **Key Classes:** `sticky top-0 min-h-[72px] bg-surface ... border-b border-outline-variant`; breadcrumb `Organisations / {org name ▾} / {page label}` using `font-label-md text-label-md`, current page in `text-primary font-bold`; search input `pl-10 pr-4 py-2 bg-surface-container-low border-none rounded-full`; dropdown panels (org switcher, event search, notifications, user menu) all share one recipe: `bg-white rounded-xl panel-shadow border border-outline-variant py-2 z-20`, closed by a `fixed inset-0 z-10` click-catcher; unread notification dot: `w-2.5 h-2.5 bg-error rounded-full border-2 border-surface`
- **Pattern notes:** `getPortalPageLabel(pathname)` (`src/lib/portalBreadcrumb.ts`) drives the breadcrumb's current-page label — add new routes there, don't hardcode a label per page. The "Create" button always links to `/portal/events` (create-event entry point), not a dropdown.

### Dashboard

#### MetricCard

> **Retired in 071 (2026-12-17):** deleted with the old organisation Home. The one Home is `OrgHomeV2` (Feature 047a). The text below is design history; don't build from it.
- **File:** `src/components/portal/MetricCard.tsx`
- **Key Classes:** `bg-white p-6 rounded-[20px] border border-[#E4EAF0] panel-shadow relative overflow-hidden group`; oversized background icon `absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20`; icon chip `w-10 h-10 rounded-lg flex items-center justify-center mb-4` with `bg-primary/10 text-primary` (or `secondary/10`/`text-secondary` for the `accent="secondary"` variant); value `text-headline-md font-headline-md`; label `text-label-sm font-label-sm text-on-surface-variant`; trend row `mt-4 flex items-center gap-1 font-semibold` colored to match `accent`
- **Pattern notes:** `accent` prop is `'primary' | 'secondary'` only — don't add more accent variants without updating this entry. Shows `—`/`…` placeholders while `loading`.

#### NextMilestoneCard

> **Retired in 071 (2026-12-17):** deleted with the old organisation Home. Readiness is shown with `ReadinessBadge` (see **Studio 2.0 readiness (Feature 034)**). The text below is design history; don't build from it.
- **File:** `src/components/portal/NextMilestoneCard.tsx`
- **Key Classes:** `bg-white rounded-[20px] border border-[#E4EAF0] panel-shadow overflow-hidden`; colored header band `h-32 bg-primary relative` with a bottom-anchored label/title overlay (`absolute inset-0 p-6 flex flex-col justify-end text-white`); pill badge `px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm text-[10px] font-bold uppercase tracking-wider`; days-left stat `text-headline-md font-headline-md text-primary`; progress bar `h-2 bg-surface-container-low rounded-full overflow-hidden` with inline `width: {progress}%` fill; loading state `h-64 ... animate-pulse`.
- **Pattern notes:** `daysLeft` and `progress` are computed from real `event.starts_at` and `EventStats`, not mock data — this card only renders once real event/stats data resolves.

#### NeedsAttentionCard

> **Retired in 071 (2026-12-17):** deleted with the old organisation Home. `OrgHomeV2`'s "Needs attention" list replaces it. The text below is design history; don't build from it.
- **File:** `src/components/portal/NeedsAttentionCard.tsx`
- **Key Classes:** Card shell same as `MetricCard`; empty/all-clear state `flex items-center gap-3 p-3 bg-green-50 rounded-xl border border-green-100` with a `check_circle` icon; each attention item is `flex gap-3 p-3 rounded-xl border` with caller-supplied `bgClass`/`iconClass` (e.g. `bg-red-50 border-red-100` + `text-red-500` for a warning).
- **Pattern notes:** Takes a generic `AttentionItem[]` — the page assembling the dashboard decides what counts as "needs attention" and supplies the color classes per item; the component itself has no domain logic.

#### RecentActivityCard
- **File:** `src/components/portal/RecentActivityCard.tsx`
- **Key Classes:** Timeline via a `before:` pseudo-element vertical line (`before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[2px] before:bg-surface-container-high`); each entry is a `w-6 h-6 rounded-full border-4 border-white` dot (caller supplies `dotClass` for color) plus `font-bold` actor name inline with the description.
- **Pattern notes:** Purely presentational — `TopHeader`'s notification dropdown uses the same timeline visual language but its own markup, not this component; if you touch one, check whether the other should match.

#### QuickActionsCard
- **File:** `src/components/portal/QuickActionsCard.tsx`
- **Key Classes:** Action row: `flex items-center gap-3 px-4 py-3 border border-outline-variant rounded-xl hover:border-primary hover:bg-primary/5 transition-all group`, icon turns `text-primary` on hover via `group-hover:text-primary`.
- **Pattern notes:** Mixes `<button onClick>` (Create Event, Add Person — opens a modal owned by the parent page) and `<Link>` (Assign People — navigates) in the same visual row style; match whichever the action actually needs, don't force everything through one or the other.

#### EventsOverviewPanel
- **File:** `src/components/portal/EventsOverviewPanel.tsx`
- **Key Classes:** Card shell `bg-white rounded-[20px] border border-[#E4EAF0] panel-shadow`; segmented tab control `flex bg-surface-container-low p-1 rounded-xl` with active tab `bg-white text-primary panel-shadow`; table `thead` cells `font-label-md text-label-md text-on-surface-variant`, rows `divide-y divide-outline-variant/30`, `hover:bg-surface-container-low/20`; per-event type icon chip `w-10 h-10 rounded-lg bg-primary-container/20`; progress cell reuses the same thin-bar pattern as `NextMilestoneCard`; status pill sourced from `EVENT_STATUS_PILL_CLASSES`/`EVENT_STATUS_LABELS` (`portalLabels.ts`) — never hardcode status colors per usage.
- **Pattern notes:** Reusable with `limit`/`title`/`showFooterLink` props — the same component powers both the full `/portal/events` list and a trimmed dashboard preview. Columns progressively hide on narrow viewports (`hidden sm:table-cell`, `hidden md:table-cell`) rather than the table scrolling horizontally.

#### OrgPeoplePanel
- **File:** `src/components/portal/OrgPeoplePanel.tsx`
- **Key Classes:** Same card/table shell as `EventsOverviewPanel`; role badge `px-2.5 py-1 rounded-md bg-surface-container-low text-on-surface-variant text-xs font-semibold`; destructive/admin-toggle action text-only buttons (`text-red-700 hover:bg-red-50` to revoke, `text-primary hover:bg-primary/5` to grant) rather than `.btn-danger`/`.btn-primary` — small inline table actions don't use the full button classes, only icon-button or text-button treatments.
- **Pattern notes:** Every action prop (`onToggleAdmin`, `onEditPerson`, `onRemovePerson`) is optional — the same panel renders a read-only view when the caller omits them. Follow this "optional action props" shape for any other panel that might need a stripped-down variant.

### Master-detail two-column layout (Games, Excursions, Attendee Travel)
- **Files:** `src/app/portal/events/[eventId]/games/page.tsx` (original), `.../excursions/page.tsx` (categories/excursions), `.../attendee-travel/page.tsx` (attendees/travel entries — 3rd consumer, and the first where the left list is a genuine **picker** rather than a managed entity list in its own right)
- **Key Classes:** `grid grid-cols-1 lg:grid-cols-3 gap-6`; left list `lg:col-span-1` — each row `cursor-pointer rounded-[20px] p-3 border transition`, selected: `border-primary bg-primary/5`, unselected: `border-[#E4EAF0] bg-white panel-shadow hover:border-primary/30`; right detail panel `lg:col-span-2`, empty state before anything is selected: `flex items-center justify-center h-64 bg-white border border-[#E4EAF0] rounded-[20px] panel-shadow text-on-surface-variant text-sm`.
- **Pattern notes:** Use when a section has a real parent→children relationship (game→questions, category→excursions, attendee→travel entries) that's too shallow to justify a full nested-tab UI but too structured for a flat list. Selecting a left-list item drives a `useEffect` that fetches its children; clicking inside a row's own action buttons must `e.stopPropagation()` so it doesn't also trigger row selection. When the left list is an attendee/person picker rather than a managed entity, add a search input above it (`attendee-travel/page.tsx`) and cap its height with `max-h-[600px] overflow-y-auto custom-scrollbar` — org/event membership lists can get long in a way games/categories lists don't.

### Global-vs-event-scoped toggle (nullable `event_id`)
- **Files:** `excursions/page.tsx` (`excursion_categories` and `excursions` both use this)
- **Key Classes:** A single checkbox — `<input type="checkbox" checked={form.is_global} .../>` + `<span>Apply to all events</span>` — same visual weight as any other boolean field, no special styling.
- **Pattern notes:** Several tables (`excursion_categories`, `excursions`, and — per `schema-reference.md` — `expo_spaces`/`news_items` too, relevant to Phases 11–12) use a nullable `event_id` where `NULL` means "shown on every event," not "unscoped/broken." Map that directly to one boolean form field: checked → save `event_id: null`; unchecked → save `event_id: eventId`. When loading a row for edit, derive the checkbox from `row.event_id === null` — don't add a third state. Default **unchecked** or new rows (event-scoped by default), per `schema-reference.md`'s own portal guidance, even though it isn't the DB column's own default.

#### TagInput
- **File:** `src/components/portal/TagInput.tsx` — extracted 2026-08-20 when News Feed (`themes`) became a 2nd consumer alongside Expo Directory (`chips`), per this codebase's "extract on 2nd consumer" convention (see also `ImageField`, `moveItem`).
- **Key Classes:** Add row `flex gap-2`: `input flex-1` + `btn-secondary text-xs` "Add" button (also triggered by Enter in the input); rendered tags `flex flex-wrap gap-2 mt-2`, each one `flex items-center gap-1 bg-primary/5 border border-primary/20 rounded-full px-3 py-1` with the label in `text-sm text-primary` and a `×` remove glyph in `text-primary/60 hover:text-error` — the same pill style already established in the Networking page's option chips, reused here even though the underlying data shape differs (a plain `text[]` array field here vs. separate DB rows there).
- **Pattern notes:** Controlled component — `value: string[]` + `onChange: (tags: string[]) => void`, owns only its own input-in-progress text, not the array. Use for any free-text tag list on a `text[]` column; for a *fixed* enum instead (like `disabled_menu_items`), use the checkbox-grid pattern, not this.

### Card grid with hover-overlay actions (Event Photos, Gallery)

> **Retired in 071 (2026-12-17):** the old Event Photos and Gallery pages are deleted. Use **Studio 2.0 media grid (Feature 037)**. The text below is design history; don't build from it.
- **File:** `src/app/portal/events/[eventId]/event-photos/page.tsx` (also see `gallery/page.tsx` for the original)
- **Key Classes:** Grid `grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4`; card `group relative bg-white border border-[#E4EAF0] rounded-[20px] panel-shadow overflow-hidden`, image `w-full h-40 object-cover`; hover overlay `absolute inset-0 bg-black/0 sm:group-hover:bg-black/40 transition-all flex items-end justify-between opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-2` — actions are always visible on touch devices (no hover), only overlay-revealed on `sm:` and up; small white pill buttons (`text-xs bg-white text-on-surface px-2 py-1 rounded-lg font-medium hover:bg-surface-container-low`) for non-destructive actions, `bg-error text-white` for delete.
- **Pattern notes:** Event Photos is otherwise a standard top-level CRUD list (`FormModal` + `.input` fields + `display_order`, same shape as Activities/FAQs/Info Center) — only the **list view** borrows Gallery's card-grid-with-overlay presentation instead of the row-list presentation everything else uses, because it's photo content. Don't reuse the diffed-sub-list pattern (Agenda's Speakers, Activities' gallery images) here — `event_photos` rows are top-level records with their own `id`, not children nested inside another entity's edit form.

### Compact row list (Speakers — route/table still `facilitators`)

> **Retired in 071 (2026-12-17):** the old Speakers page is deleted. Speakers use `DataTable` and an inspector (**Studio 2.0 list editing, Feature 031**). The text below is design history; don't build from it.
- **File:** `src/app/portal/events/[eventId]/facilitators/page.tsx`
- **Key Classes:** row `flex items-center gap-3 bg-white border border-[#E4EAF0] rounded-2xl panel-shadow px-4 py-2.5`, list `space-y-2`; avatar `40px` (was `48px`); text stack `leading-tight` with `text-sm`/`text-xs`/`text-[11px]` for name/title/group (was `base`/`sm`/`xs`).
- **Pattern notes:** Tightened 2026-08-20 — rows were oversized (~96px) and wasted vertical space; this brings a row to ~64–72px while keeping the avatar+3-line-text content readable and the Edit/Delete click targets unchanged. This density change is scoped to Facilitators only (that's what was reported as too tall) — don't propagate it to other row-list pages (FAQs, Info Center, etc.) without a separate reason to.

### Modals

#### CreateEventModal — guided creation stepper (Feature 016 pass 17)

> **Retired in 071 (2026-12-17):** the step-by-step dialog is gone. `CreateEventModal` keeps the state and saving, and always renders the one-sheet `CreateEventSheetV2` (Feature 048b); a new event opens with Guided build on. The text below is design history; don't build from it.
- **File:** `src/components/portal/CreateEventModal.tsx`
- **Shape:** custom dialog (`max-w-3xl max-h-[90vh] flex flex-col`). The header has the step question as the title plus a numbered step indicator (done = `bg-primary text-white` ✓, current = `bg-primary/15 text-primary ring-1 ring-primary` + `aria-current="step"`). The body scrolls. The footer holds `Save & exit`/`Cancel` (text) on the left and `Back` (`btn-secondary`) + `Continue`/`Create event` (`btn-primary`) on the right.
- **Steps:** Event basics → Products (only when the org has both) → Modules (`ModulePicker`) → Get ready (module-aware checklist + summary + Create).
- **State:** local only between steps. It's mirrored to an on-device draft (localStorage `bendie.portal.createEventDraft.{orgId}`) so Back/Next, closing or a reload never loses input. The draft is cleared on success or with "Discard draft". The only network call is the final `POST /api/events/create`.
- **Product cards:** `rounded-2xl border-2 p-4`, selected `border-primary bg-primary/5` + `check_circle`, `role="radio"` + `aria-checked`.

#### Product environment (Feature 016 pass 20)

> **Updated in 071 (2026-12-17):** `TopHeader` and the old `EventLayout` are gone; the product switch now lives in the `AppShell` top bar (`ProductSwitchV2`). The colour rule below still applies.
- **Files:** `src/lib/productPresentation.ts` (`PRODUCT_PRESENTATION` by role + `NEUTRAL_PRESENTATION`), applied in `TopHeader.tsx` and `EventLayout`. The Event Areas row and the current-area section stay flat and open (divider lines + underline). No card or glass containers (pass 21 correction).
- **Rule:** product colour (Bendie `primary`, Planner orange) only on environmental surfaces: the header 2px strip (60%), 3.5% tint and 20% border (identical recipe for both products); the selected switcher segment (white, accent text/ring, dot, `aria-pressed`; constant geometry); the active event-area underline, area heading and current/previous step. Search, organisation selector and switcher track use `NEUTRAL_PRESENTATION.controlSurface` (`h-10`, `rounded-xl`) and take the accent only on focus. Never on action buttons, cards, tables or backgrounds. Always derived from the route-based product (`useProduct` / `resolveEventTabProduct`), never separate state. Organisation-global pages stay neutral.

#### "+ New Event" / CreateEventProvider (Feature 016 pass 20)
- **Files:** `src/contexts/CreateEventContext.tsx` (mounted in `app/portal/layout.tsx`).
- **Rule:** every event-creation entry point calls `useCreateEvent().openCreateEvent(productHint)`. Never mount another `CreateEventModal`, and never link "create" to a list page.

#### DismissibleTip (Feature 016 pass 19)
- **File:** `src/components/portal/DismissibleTip.tsx`
- **Shape:** `rounded-xl border border-primary/20 bg-primary/5 p-3`, an icon, a title and body, and a "Got it" link. Once dismissed it collapses to a small "Show help" link (`help` icon), so the information stays reachable. Remembered per browser in localStorage (`bendie.portal.tip.{id}`).
- **Rule:** instructional help **only**. Never use it for validation errors, security or destructive-action warnings, or required notices.

#### SaveStatus + useSaveStatus (Feature 016 pass 19)

> **Retired in 071 (2026-12-17):** both deleted; they served only the old Basics, Hero and Terminology pages. Settings pages save as in **Studio 2.0 setup pages (Feature 038)** and **App appearance and Wording (Feature 039)**. The text below is design history; don't build from it.
- **Files:** `src/components/portal/SaveStatus.tsx`, `src/lib/useSaveStatus.ts`. Used on Basics, Hero & Branding and Terminology, next to the Save button (the button row is `flex flex-wrap items-center gap-3`).
- **States:** "Unsaved changes" (amber, `edit`) → "Saving…" (spinner) → "Saved" (green, only after server confirmation) / "Couldn't save your changes — they're still here. Try again" (`role="alert"`). `beforeunload` warns while dirty.
- **Rule:** only for explicit-save single-record settings forms. Never show "Saved" for local-only state (the create-event draft says "Draft saved on this device — not created yet").

#### ModulePicker / ManageModulesModal (Feature 016 pass 17)

> **Retired in 071 (2026-12-17):** `ManageModulesModal` is deleted (its only caller was the old event workspace). `ModulePicker` stays, used by the New event sheet (`CreateEventSheetV2`). Modules are changed on the Modules & visibility page (**Feature 038**). The text below is design history; don't build from it.
- **Files:** `src/components/portal/ModulePicker.tsx`, `src/components/portal/ManageModulesModal.tsx` (opened from the "Manage modules" pill in the event workspace header, `EventLayout`)
- **Shape:** grouped `fieldset`s (the `MODULE_CATEGORIES` order), two-column checkbox cards (`rounded-xl border p-3`; checked `border-primary bg-primary/5`; always-included cards are disabled with an "Always included" chip). "Select all" / "Clear optional" sit above. An amber "Nothing is deleted" note appears when a previously-on module is unticked.
- **Pattern notes:** display preference only. Saving is one `events` update with `.select('id')`, because an RLS-denied update returns zero rows rather than an error. The result is applied with `EventContext.patchCurrentEvent`: no refetch, no loading state, no remount.

#### FormModal
- **File:** `src/components/portal/FormModal.tsx`
- **Key Classes:** Backdrop `fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4` (click closes); card `bg-white rounded-[20px] panel-shadow p-6 w-full {maxWidthClassName} max-h-[90vh] overflow-y-auto` (click inside stops propagation so it doesn't close); header row `flex items-start justify-between gap-4 mb-4` with the title (`font-headline-sm text-headline-sm text-on-surface`) and a top-right close button (`p-1.5 -m-1.5 rounded-full text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface`, `close` icon).
- **Pattern notes:** This is the **required** shell for every add/edit form in the portal — added 2026-08-19 to fix a real bug: every list-based section used to render its add/edit form as an inline panel positioned right after the page header, above the list. Editing an item near the bottom of a long list yanked the page back to the top with no visual connection to what was clicked — looked like the app was broken. `maxWidthClassName` defaults to `max-w-3xl`; pass a narrower one (`max-w-md`, `max-w-xl`) for shorter forms. Converted to this shell: `facilitators`, `agenda` (session form), `activities`, `faqs`, `emergency` (both the contact form and the image form), `info-center`, `networking` (add-question form), `games` (both the game form and the question form), and `EditProfileModal`. `CsvImportModal` is a separate, deliberately different flow (import, not edit) and was left as-is.

### Content Editor Pages (per-section pattern, not a shared component)

#### Event Basics form pattern (single-entity pages — no list, no modal)

> **Retired in 071 (2026-12-17):** the old Basics page is deleted. Use **Studio 2.0 setup pages (Feature 038)** (Event details). The text below is design history; don't build from it.
- **File:** `src/app/portal/events/[eventId]/basics/page.tsx`
- **Key Classes:** Card: `bg-white border border-[#E4EAF0] rounded-[20px] panel-shadow p-6 sm:p-8 space-y-6`; field grid: `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5`; loading skeleton: `animate-pulse h-96 bg-surface-container-low rounded-[20px]`; save row: `pt-2 border-t border-outline-variant` + `.btn-primary`
- **Pattern notes:** This is the canonical shape for pages editing **one row that always exists** (`hero`, `theme`, `terminology` follow this too — plain `useState` form, `useEffect` load, `handleSave` with `supabase.from().update()`, `react-hot-toast` feedback, no add/edit toggle since there's nothing to add). For pages that manage a **list** of records (facilitators, agenda, activities, faqs, emergency, info-center, networking, games), the add/edit form is a `FormModal` (see Modals above) — never an inline panel.

#### Checkbox group for a `text[]` field

> **Retired in 071 (2026-12-17):** the old Basics page's attendee-app menu checkboxes are gone; menu visibility is on Modules & visibility (**Feature 038**). The text below is design history; don't build from it.
- **File:** `src/app/portal/events/[eventId]/basics/page.tsx` (`disabled_menu_items` section)
- **Key Classes:** Section wrapper: `border-t border-outline-variant pt-6`; heading `text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wide mb-1`; grid `grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3`; each option `flex items-center gap-2 cursor-pointer` wrapping a `w-4 h-4 accent-primary rounded` checkbox (same checkbox style as every other boolean field in the codebase).
- **Pattern notes:** For a `text[]` column with a fixed, DB `CHECK`-constrained set of allowed values, render every allowed key as its own checkbox (label lookup in a `Record<string, string>` constant, e.g. `MENU_ITEM_LABELS`) rather than a multi-select or freeform tag input — matches the CHECK constraint 1:1 so an invalid value can never be produced client-side. Toggle handler adds/removes the key from the form array; never submit values outside the known set.

#### ImageField
- **File:** `src/components/portal/ImageField.tsx` — extracted 2026-08-19 when Activities became a second consumer (was inline in `hero/page.tsx` only until then).
- **Key Classes:** `flex gap-2` row: `input flex-1` (or `text-sm` if `compact`) + an optional `btn-secondary` "Browse Assets" button (`photo_library` icon); preview `mt-2 rounded-xl overflow-hidden border border-outline-variant bg-surface-container-low` at `h-36` (or `h-20` if `compact`), image `object-contain`, hidden via `onError` if the URL 404s.
- **Pattern notes:** `onBrowse` is optional — omit it (or pass `undefined`, e.g. while `organizationId` hasn't loaded yet) to fall back to a plain URL-paste field with no picker button. Pass `compact` for a smaller preview when the field is one row inside a repeatable list (see Activities' gallery images) rather than a full-width standalone field (see Hero's four image fields).

#### Repeatable image list (Activities — hero slot + gallery list)
- **File:** `src/app/portal/events/[eventId]/activities/page.tsx`
- **Pattern notes:** Hero image is a single `ImageField` (0-or-1 `activity_images` row with `image_type='hero'`). Gallery images reuse the same diffed-list save pattern as Agenda's Speakers (`key`/`dbId` per row, `moveItem` for reorder, delete/update/insert diff against `originalImageIds` on save) — each row is a compact `ImageField` + an alt-text input + up/down/remove. `moveItem` moved to `src/lib/reorder.ts` when Activities became its second consumer (was local to `agenda/page.tsx` only until then) — import it from there, don't redefine it locally again.
- **Note:** `AssetPickerModal` picks from the **organization's** shared asset library (`organization_assets` / `org-assets` bucket), not an event- or activity-scoped one — same image can be reused across activities/events in the same org. Needs `organizationId`, sourced from `useEvent()`'s `currentEvent.organization_id` (no extra fetch needed, unlike `hero/page.tsx` which fetches it directly because it needs other `events` columns in the same query anyway).

#### Theme Colors — Theme Designer (summary page + designer modal + phone preview)
- **Files:** `src/app/portal/events/[eventId]/theme/page.tsx` (summary), `src/components/portal/ThemeDesignerModal.tsx` (includes the inline `ColourControl`), `src/components/portal/EventThemePreview.tsx`, `src/lib/eventTheme.ts` (field → attendee-app mapping, defaults, presets, colour maths)
- **Colour control:** a large card (`rounded-2xl border-2 p-4`; active state `border-primary bg-surface-container-low` plus an "Outlined in preview" text chip). The visible row (48px swatch, HEX, `bg-primary-fixed` "Choose colour" pill) has the native `<input type="color">` stretched over it (`absolute inset-0 opacity-0 cursor-pointer`), so the whole control opens the picker. Focus shows as `focus-within:ring-2 focus-within:ring-primary`.
- **HEX field:** secondary, below the control. `.input text-sm font-mono`, `aria-invalid` + `aria-describedby` error text.
- **Selected swatches:** `aria-pressed` + a check icon, never colour alone.
- **Preview highlight:** `outline-dashed outline-2 outline-offset-2 outline-amber-500`, static. It's an annotation style no real app component uses, so it's never mistaken for a component border (pass 16 replaced the ring, which read as a double border). Themed preview elements are `<button>`s that select their field.
- **Phone frame (pass 16):** one `PHONE` constant set (256×540, radius 36, border 7, status bar 26, nav 48) shared by every screen. Scaling is uniform only, via `.phone-preview-scaler` / `--phone-scale` (1 → 0.86 → 0.74 for short desktop viewports and ≤380px widths). Never set breakpoint-specific widths or font sizes inside the frame. Status icons are small inline SVGs (10px tall); the rest follow `ICON` (header action 14, nav 15, menu and content 16).
- **Pattern notes:** Native picker, not `react-color` (still unused). All editing is local draft; persist only on Apply. The discard confirmation uses `useConfirm`. If another page needs a colour picker, reuse `ColourControl`'s overlay approach.

#### Repeatable/nested list panel (Speakers & Breakout Rooms)

> **Updated in 071 (2026-12-17):** the old Agenda page's inline `SpeakersPanel` is deleted; sessions are edited in the session inspector (**Feature 033**). `BreakoutRoomsEditor` stays (used by `RoomsDialog`).
- **Files:** `src/app/portal/events/[eventId]/agenda/page.tsx` (`SpeakersPanel`, inline) and `src/components/portal/BreakoutRoomsEditor.tsx` (extracted in Feature 021, 2026-10-14; rooms are now table-backed and saved via the `save_breakout_rooms` RPC, so the "jsonb serialized on save" note below no longer applies to rooms)
- **Key Classes:** Panel wrapper `border-t border-outline-variant mt-4 pt-4`; each list row `flex items-center gap-3 bg-surface-container-low rounded-xl p-3` (flat list) or `bg-surface-container-low rounded-xl p-4` (card-style, for nested/2-level lists like rooms); reorder controls are a `flex items-center gap-0.5` trio of icon-only buttons (`arrow_upward` / `arrow_downward` / `close` or `delete`, each `p-1 rounded text-on-surface-variant hover:text-primary` or `hover:text-error` for the remove action), `disabled:opacity-30 disabled:cursor-not-allowed` at the first/last position; an "add new" row sits at the bottom of the list, not the top.
- **Pattern notes:** This is the established shape for any field that's an array of sub-records edited inline within a parent form (session speakers, breakout rooms, and each room's own mini-agenda). State lives in the parent page as a plain array with a stable client-side `id`/`key` per item (`crypto.randomUUID()` for new entries); reordering is a `moveItem<T>(list, index, direction)` array-swap helper — **no `@dnd-kit`**, matches the codebase-wide "not yet adopted" status for that dependency (`code-standards.md`). For a jsonb-backed field (no DB rows, e.g. `breakout_rooms`), the whole array just gets serialized on save. For a join-table-backed field (e.g. `agenda_session_speakers`), track each item's real DB id separately from its list key (`dbId: string | null`) and diff on save: delete ids no longer present, update the ones that still exist, insert the ones with `dbId === null`.

#### Choice cards (radio options that explain themselves)
- **Files:** `src/app/portal/events/[eventId]/agenda/page.tsx` ("Session format": Regular / Breakout), `src/components/portal/BreakoutRoomsEditor.tsx` ("Who places attendees": 3 modes). Added in Feature 021, 2026-10-14.
- **Key Classes:**
  - **Wrapper:** `<fieldset>` with a `<legend>` (`text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wide mb-2` or `.label`); grid `grid grid-cols-1 sm:grid-cols-2|3 gap-2`.
  - **Each option:** `<label>` `flex items-start gap-2 rounded-xl border p-3 cursor-pointer transition`. Selected: `border-primary/40 bg-primary/5`. Otherwise: `border-outline-variant hover:border-primary/30`.
  - **Inside the option:**
    - the native radio, `mt-1`
    - an optional Material icon, `text-[20px] text-on-surface-variant mt-0.5`
    - the title, `text-sm font-medium text-on-surface`
    - a one-line hint, `text-xs text-on-surface-variant`
- **Pattern notes:**
  - Use this instead of a `<select>` when each choice needs a one-line explanation (it changes behaviour, not just a value).
  - Keep the native radio for keyboard and screen-reader support; the whole card is the label.
  - Labels and hints live in a constant (e.g. `BREAKOUT_MODE_LABELS` in `src/lib/breakoutRooms.ts`), so the list row and other screens use the same words.

#### Breakout marker on agenda list rows

> **Updated in 071 (2026-12-17):** the old Agenda list is deleted; the Agenda table is in **Studio 2.0 Agenda (Feature 033)**.
- **File:** `src/app/portal/events/[eventId]/agenda/page.tsx` (session list). Added in Feature 021.
- **Key Classes:**
  - **Badge:** `inline-flex items-center gap-0.5 text-[10px] font-bold uppercase tracking-wider px-1.5 py-px rounded bg-tertiary-fixed text-on-tertiary-fixed-variant` + `meeting_room` icon (`text-[12px]`) + "Breakout · N rooms". Token classes; the earlier raw `bg-purple-100 text-purple-700` was replaced in convergence task T032.
  - **Mode label after the badge:** `text-[11px] text-on-surface-variant`.
  - **Room names under the title:** `text-xs text-on-surface-variant truncate mt-0.5`, joined with " · ", with the full list in `title`.
- **Pattern notes:**
  - The Location column falls back to "N rooms" when the session has no location of its own.
  - Regular sessions render exactly as before.

#### Room assignment window (Manage people)
- **File:** `src/components/portal/BreakoutAssignmentsModal.tsx` (Feature 021, 2026-10-14). Uses `FormModal` with `confirmDiscard={false}` and `maxWidthClassName="max-w-5xl"`, because each change saves immediately.
- **Key Classes:**
  - **Room card:** `section` `border border-outline-variant rounded-xl p-3`; heading `text-sm font-semibold text-on-surface truncate`; room location `text-[11px] text-on-surface-variant`.
  - **Headcount pill:** `text-xs font-bold px-2 py-0.5 rounded-full tabular-nums`. Normal: `bg-surface-container-low text-on-surface-variant`. Over capacity: `bg-error/10 text-error` + " · over capacity". Text: "N / cap", or "N · no limit".
  - **Person row:** `flex items-center gap-2 py-1.5`.
    - Name: `text-sm text-on-surface truncate`.
    - Meta line: `text-[11px] text-on-surface-variant` (email · source · time).
    - Action: an inline `input text-xs py-1 w-auto` `<select>` of rooms with "Unassign" / "Assign to…".
  - **Lists:** `divide-y divide-outline-variant/40 max-h-64 overflow-y-auto custom-scrollbar pr-1`.
- **States:**
  - **Loading:** a skeleton grid of `h-40 bg-surface-container-low rounded-xl`.
  - **Error:** an icon, a message and a `btn-secondary` "Try again".
  - **Empty:** messages for "no rooms" and "no attendees".
- **Pattern notes:**
  - Changes are optimistic and roll back with a toast on error.
  - Bulk edits go through **Download list / Upload list** (`btn-secondary text-sm py-1.5`). The upload is a `CsvImportModal` rendered as a *sibling* of the `FormModal` (not inside it), so it stacks on top and Escape doesn't close both.
  - The search box carries `data-ignore-dirty`.

#### CsvImportModal: optional grouped import and file warnings
- **File:** `src/components/portal/CsvImportModal.tsx`. Options added in Feature 021.
- **Pattern notes:**
  - **`refineResults(results)`:** cross-row checks after the per-row parse, e.g. duplicates, or rows that must agree.
  - **`previewWarnings(validData)`:** non-blocking warnings, shown in the preview in a token-styled box: `rounded-xl border border-tertiary-container bg-tertiary-fixed/40 p-3`, `text-xs text-on-tertiary-fixed-variant`, with a `warning` icon. Use this for any "won't stop the import" notice. The older "Needs attention" error block in the same file still uses raw amber classes (pre-existing, not changed here).
  - **`importAll(validData)`:** replaces the per-row loop when several rows form one record. The agenda spreadsheet uses it: one session per title and start, one row per breakout room. It returns one outcome per row, and a success `notice` (e.g. "Updated the existing session") appears in the results table.

#### CsvImportModal: sheet picker and "Match your columns" step (Feature 023)

File: `src/components/portal/CsvImportModal.tsx`
Last updated: 2026-11-16

| Property         | Class |
| ---------------- | ----- |
| Background       | modal `bg-white`; table head `bg-surface-container-low/50` |
| Border           | `border border-outline-variant` (table, sheet options); rows `divide-y divide-outline-variant/30` |
| Border radius    | `rounded-xl` (table, sheet options, error panel); chips `rounded-full` |
| Text — primary   | `text-sm text-on-surface font-medium` (field / sheet name) |
| Text — secondary | `text-xs text-on-surface-variant`; Required/Optional `text-[10px] font-medium` (`text-error` / `text-on-surface-variant`) |
| Step heading     | eyebrow `text-xs font-bold uppercase tracking-wide text-primary` + `text-sm text-on-surface-variant mt-0.5` (same as the pick step) |
| Spacing          | step `space-y-4`; cells `px-3 py-2`; sheet option `p-3 gap-3`; actions `flex gap-3 pt-2` |
| Hover state      | sheet option `hover:bg-surface-container-low/50` |
| Shadow           | none (modal `panel-shadow` only) |
| Accent usage     | status chips: Matched `bg-primary/10 text-primary`; Suggested `bg-tertiary-fixed/40 text-on-tertiary-fixed-variant`; Chosen by you `bg-surface-container-low text-on-surface`; Not matched `bg-surface-container-low text-on-surface-variant` |
| Error state      | panel `bg-error/5 border border-error/20 rounded-xl p-4`, `text-sm font-medium text-error`; invalid select `input border-error` |
| Loading state    | `text-xs text-on-surface-variant` + `material-symbols-outlined animate-spin` `progress_activity`, `role="status"` ("Reading file…") |

**Pattern notes:**
- **Flow:** pick → sheet (only when a workbook has more than one populated sheet) → map (only when `needsColumnReview` is true) → preview → result. Files whose headings already match the template keys skip both new steps.
- **Mapping row:** template label plus Required/Optional chip | `select.input` of the file's headings plus "— None —" | status chip. Changing a select marks it "Chosen by you".
- **Blocking checks:** Continue stays disabled while a required field is unmatched or one heading is chosen twice. The error panel names the fields, lists "Columns we found" and offers the example-spreadsheet download. This replaced the old preview "missing required column" panel.
- **Downloads:** `btn-secondary text-sm py-1.5 w-fit` with the `download` symbol: "Download corrected CSV" (preview), "Download error report" (result). Built in the browser via `downloadCsv` in `csvImport.ts`.
- **Reuse this mapping table** for any future "match external columns to our fields" flow, rather than building a new one.
- **Colours:** new markup uses tokens only. The preview's "Ready / Needs attention" chips and result banners still use the pre-existing raw `green-*` / `amber-*` classes (unchanged, flagged for `/review`).

### Global Form Primitives (defined in `globals.css`, not React components)

`.input`, `.label`, `.hint`, `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.panel-shadow`, `.custom-scrollbar` — see `ui-tokens.md` for exact definitions. Always reuse these classes rather than rebuilding equivalent styles per component.

### Studio 2.0 Foundation Tokens (Feature 029)

File: `tailwind.config.js`, `src/globals.css` (full reference: `ui-tokens.md` → "Studio 2.0 tokens (Feature 029)"; contract: `specs/029-design-tokens-foundation/contracts/ui-tokens-contract.md`)
Last updated: 2026-11-20

| Property | Class |
| --- | --- |
| Border radius: chip / tag / dense input | `rounded-ui-sm` (6px) |
| Border radius: button / menu / popover | `rounded-ui-md` (10px) |
| Border radius: panel / card / dialog / sheet / inspector | `rounded-ui-lg` (14px) |
| Shadow | `shadow-elev-0` flat · `shadow-elev-1` raised · `shadow-elev-2` floating · `shadow-elev-3` modal |
| Status badge | `text-status-<s>-fg bg-status-<s>-bg border-status-<s>-border` + its Material icon + a text label (`s` = blocking/`error`, warning/`warning`, done/`check_circle`, info/`info`, neutral/`radio_button_unchecked`) |
| Product tag | `text-product-<p>-fg bg-product-<p>-bg`; dot `bg-product-<p>-dot` (`p` = bendie / planner) |
| Row height | `h-row` (44px) default · `h-row-compact` (36px) tables only |
| Control height | `h-control` (36px) pointer · `h-control-touch` (44px) touch |
| Motion | `duration-motion-{fast,base,panel}` + `ease-motion-{standard,panel}` |
| Focus state | Global `:focus-visible` outline (2px `primary`, 2px offset); explicit `.focus-ring` |
| Accent usage | Product accents on tags only; actions stay `primary` |

**Pattern notes:**
- **Foundation only (2026-11-20):** no existing component uses these yet. Existing components keep their current classes (`rounded-[20px]`, `rounded-xl`, `panel-shadow`, `EVENT_STATUS_PILL_CLASSES`) until each page is migrated in its own Studio 2.0 feature. New Studio 2.0 components (shell, data table, inspector, readiness) must use these tokens, not the legacy values.
- **Status is never colour alone:** a status badge without its icon **and** label doesn't match the pattern.
- **Focus:** don't add per-component focus rings in new code. The global rule covers links, buttons, tabs, menu items, options and tabbable elements. Use `.focus-ring` only on elements outside that list. Never `outline-none` without a visible replacement. Form fields keep the `.input` ring.
- **Motion:** use only the `motion-*` tokens. The global `prefers-reduced-motion` rule makes them instant; spinners and skeleton pulses keep running.
- **Consistency flag (from 029 verification):** the selected segment in `EventsOverviewPanel.tsx:85` uses `panel-shadow` as its "selected" marker. It's fine today, but when migrated it should use a token-based selected state (`bg-white shadow-elev-1`) so a soft shadow isn't confused with focus.

### Studio 2.0 App Shell (Feature 030, v2 layout)

File: `src/components/shell/{AppShell,OrgSidebar,EventSidebar,ContextStrip,Breadcrumbs,RightPanel}.tsx` (`ShellToggle` deleted in 071), `src/globals.css` (`.shell-sidebar-panel`, `[data-shell-chrome]`), `tailwind.config.js` (`shellwide`/`shellrail`/`shelldrawer` screens)
Last updated: 2026-11-23

| Property | Class |
| --- | --- |
| Top bar | `h-16 bg-surface-container-lowest border-b border-outline-variant px-3 sm:px-4`, `data-shell-chrome`; holds the reused `HeaderActions` |
| Sidebar surface | `bg-surface-container-lowest border-r border-outline-variant`; width `shellwide:w-[264px]` · rail `shellrail:w-[72px]` (expands to 280px over the canvas, `shadow-elev-2`) · drawer `shelldrawer:w-[280px]` |
| Sidebar sections | header / nav / footer split by `border-outline-variant`, each `p-3` |
| Nav item | `SHELL_ITEM` = `flex items-center gap-3 px-3 rounded-ui-md text-sm h-control-touch` (`h-row-compact` at rail/wide); icon `material-symbols-outlined text-[20px]` |
| Nav item idle / hover | `text-on-surface-variant hover:bg-on-surface/[0.05] hover:text-on-surface` |
| Nav item active | `bg-primary/10 text-primary font-semibold` + `aria-current="page"` |
| Second level | same item, `pl-11`, no icon; area header is a `button` with `aria-expanded` + `expand_more` chevron (`rotate-180` when open); current area: `text-on-surface font-semibold`, icon `text-primary` |
| Product chip (context strip) | `rounded-full px-2 py-0.5 font-medium bg-product-<p>-bg text-product-<p>-fg` + `w-1.5 h-1.5 rounded-full bg-product-<p>-dot`; text always present ("Attendee app", "Planner") |
| Planner tag on a nav item | `rounded-full bg-product-planner-bg text-product-planner-fg px-1.5 text-[10px] font-semibold` "Planner" |
| Context strip text | `text-xs`; org `text-on-surface-variant`; event `text-base font-semibold text-on-surface line-clamp-2`; visibility `text-on-surface-variant` |
| Breadcrumbs | `text-xs text-on-surface-variant`, `chevron_right` 14px separators, last crumb `text-on-surface font-medium` + `aria-current="page"` |
| Canvas | `main#shell-main`: one scroller `p-4 sm:p-gutter`; optional footer `px-4 sm:px-gutter pb-3` (Previous/Next) |
| Drawer | scrim `bg-black/40`; `role="dialog" aria-modal` only while open; slide `duration-motion-base ease-motion-standard` |
| Right panel (slot) | `w-[360px] border-l border-outline-variant bg-surface-container-lowest`; header `h-row`; close button `w-control h-control rounded-ui-sm`. Hidden until a page registers content |
| Focus state | Global `:focus-visible` outline, plus the scoped `[data-shell-chrome]` rule (2px `primary`) on every chrome control (fixes K1 in v2) |

**Pattern notes:**
- **One source of truth:** sidebars render from `useEventWorkspace()` (event) and `isOrgNavActive` (org). Never filter sections in a shell component.
- **Reuse the header parts:** the v2 top bar and org sidebar render `HeaderActions`, `HeaderOrgSwitcher` and `HeaderProductSwitcher` unchanged. Restyle through the container (e.g. `[&>.w-px]:!hidden`), not by forking them.
- **Three modes, one breakpoint set:** use only `shellwide:` / `shellrail:` / `shelldrawer:` for v2 shell geometry (exactly one matches at any size). Rail hides `.shell-label` text and `.shell-expanded-only` blocks until hover or keyboard focus.
- **New page-level shell content** (toolbar, inspector) goes in `ShellCanvas`'s `toolbar` slot or the right panel via `useRegisterRightPanelContent`. Don't add more chrome rows.
- 071 (2026-12-17): this is the only layout. v1 (`OrgSideNav`, `TopHeader`, `EventWorkspaceV1`) and the layout toggle are deleted.

### Studio 2.0 list editing: DataTable, StatusBadge, Inspector (Feature 031)

File: `src/components/data/{DataTable,StatusBadge}.tsx`, `src/components/shell/RightPanel.tsx` (`RightPanel.Portal`), `src/components/entities/SpeakerInspector.tsx`, `src/components/form/DirtyGuard.tsx`; reference page `src/components/speakers/SpeakersPageV2.tsx`
Last updated: 2026-11-24

| Property | Class |
| --- | --- |
| Table container | `bg-surface-container-lowest border border-outline-variant rounded-ui-lg shadow-elev-0 overflow-hidden` |
| Header row | `bg-surface-container-low`; cells `text-xs font-semibold text-on-surface-variant px-3 h-row-compact` |
| Sort button | header text + `unfold_more` / `arrow_upward` / `arrow_downward` (16px); `aria-sort` on the `th` |
| Body row | `border-t border-outline-variant h-row px-3`; hover `hover:bg-surface-container-low`; selected `bg-primary/5` + `aria-current` on the row's open button |
| List mode (<768px) | `ul` in the same container, `divide-y divide-outline-variant`; row button `px-3 py-2.5 min-h-row` |
| Toolbar | `flex flex-wrap items-end gap-2 mb-3`; search `input pl-9` with a search icon, `sm:w-72`; filters labelled `<select class="input">`; reset `h-control px-3 rounded-ui-md text-primary hover:bg-primary/5` |
| Empty / error | `bg-surface-container-lowest border border-outline-variant rounded-ui-lg py-10 text-center`, icon `text-5xl text-on-surface-variant/40`; error has a "Try again" `btn-secondary` |
| Loading | `h-row bg-surface-container-low rounded-ui-md animate-pulse` rows |
| StatusBadge | `inline-flex gap-1 rounded-full border px-2 py-0.5 text-xs font-medium` + `bg/text/border-status-<tone>-*` + 14px icon; variants `.Done` `.Neutral` `.Info` `.Warning` `.Blocking` |
| Inspector, docked (≥1280px) | `w-[400px] border-l border-outline-variant bg-surface-container-lowest`; header `h-row px-4 border-b`, title `text-sm font-semibold`; close `h-control aspect-square rounded-ui-sm` |
| Inspector, sheet (<1280px) | `fixed inset-y-0 right-0 z-50 w-full sm:w-[420px] shadow-elev-3`, scrim `bg-black/40`, `role="dialog" aria-modal`, slide-in `shell-sheet-in` 300ms (motion-safe only) |
| Inspector form | `grid grid-cols-1 sm:grid-cols-2 gap-4`, `.label` / `.input` / `.hint`, errors `text-xs text-error mt-1` with `aria-invalid` + `aria-describedby`; footer `sticky -bottom-4 border-t px-4 py-3` with primary, secondary and a right-aligned text `Remove` (`text-error hover:bg-error/5`) |
| Focus | Global ring; the inspector is `data-shell-chrome`, so the scoped 030 ring applies |

**Pattern notes:**
- Follow `ui-rules.md` → "How a list page is migrated": layout switch, `?<entity>=` address, `useDirtyGuard` + `confirmLeave()`, rules in the domain module.
- Columns that matter least get `priority: 'secondary'` so the docked inspector never causes sideways scroll.
- The table never filters: pass it already-filtered rows from the domain module's pure functions.
- Status is always a `StatusBadge` variant (icon + text). Product chips stay `product-*` tags (030).
- Known gap (not fixed here): the shared confirm dialog (`ConfirmContext`) has no focus management or Escape handling. 031 only added `role="alertdialog"` and a marker so Escape doesn't close an inspector underneath it.

### Studio 2.0 Agenda: day chips, session inspector, conflict badge (Feature 033)

File: `src/components/agenda/AgendaPageV2.tsx`, `src/components/entities/{SessionInspector,RoomsDialog}.tsx`, `src/components/agenda/SessionSpeakersPanel.tsx`; rules in `src/lib/agenda.ts`
Last updated: 2026-12-01

| Property | Class |
| --- | --- |
| Day chips | `role="tablist"`; chip `h-control px-3 rounded-full border text-sm font-medium`; active `bg-primary/10 text-primary border-primary/30`, count pill `bg-primary text-on-primary`; inactive `bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:border-primary/30`, count `bg-surface-container-low`. First chip is "All days" |
| Session accent | 3px bar `w-[3px] rounded-full` coloured by the session's own `accent_color` or the type fallback (`sessionAccent`) — session data, the only raw colour allowed |
| Type / breakout badges | unchanged from the v1 Agenda (`BLOCK_COLOR`, `bg-tertiary-fixed` breakout pill), uppercase 10px |
| Conflict | `StatusBadge.Warning` "N conflict(s)" with the reasons in `title` and `sr-only` text; inspector box `rounded-ui-md border border-status-warning-border bg-status-warning-bg p-3`, list `text-sm text-status-warning-fg`, note "You can still save" |
| Inspector form | single column in the 400px panel (time fields full width); format choice `rounded-ui-md border p-3`, selected `border-primary/40 bg-primary/5`; room summary `divide-y rounded-ui-md border border-outline-variant`, rows `px-3 py-2 text-sm` with headcount and seats; read-only = `<fieldset disabled>` + "(view only)" title, no footer |
| Footer | as Speakers: primary (Add session / Save changes), "Save and add another" (new only), Cancel, right-aligned text Delete |
| Modals from the inspector | `RoomsDialog` = `FormModal` portalled to `<body>`; focus moves in with `focusLatestModal()`; `RightPanel.Portal` ignores Escape while another `aria-modal` dialog is open |

**Pattern notes:**
- Default order = start time (data is passed pre-sorted, so "no sort" equals time order).
- Conflicts come only from `findConflicts` in `agenda.ts`; never compute them in a component. They warn, never block.
- Lists edited by existing controlled components (speakers, rooms) count for the unsaved-changes guard through snapshots, alongside react-hook-form's `isDirty`.
- A list inside the inspector that loads after opening shows a skeleton until loaded, so user edits can't be overwritten by the load.
- `useRecordParam(param)` (`components/data`) is the address/history logic for every list page with an inspector.

### Studio 2.0 readiness: Overview report and list badge (Feature 034)

File: `src/components/readiness/{ReadinessPanel,ReadinessBadge}.tsx`, `src/components/overview/OverviewV2.tsx`; v2 list cells in `EventsOverviewPanel.tsx` and `NextMilestoneCard.tsx`; rules in `src/lib/readiness/*`
Last updated: 2026-12-01

| Property | Class |
| --- | --- |
| Headline | `ReadinessBadge`: `StatusBadge.Blocking` "Not ready" · `.Warning` "Ready with warnings" · `.Done` "Ready" (never a percentage); on the Overview `text-sm px-3 py-1` |
| Summary card | `bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-4`; counts line `text-sm text-on-surface-variant` "Blocking n · Warnings n · Recommended x of y" (`aria-live="polite"`) |
| What's next | `rounded-ui-md border border-primary/30 bg-primary/5 p-3`, `flag` icon, label `text-xs font-semibold uppercase tracking-wide text-primary`, `btn-primary` "Fix this" |
| Area cards | `grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2`; card `rounded-ui-md border border-outline-variant px-3 py-2`; blocking `text-status-blocking-fg`, warnings `text-status-warning-fg`; "All clear" when nothing to do |
| Issue group | `section` `rounded-ui-lg border overflow-hidden`; header `px-4 py-2.5 text-sm font-semibold bg-surface-container-low border-b`; rows `px-4 py-3 divide-y`, severity badge column `w-28`, title `text-sm font-medium`, detail `text-sm text-on-surface-variant`, why `text-xs`; Fix link `h-control px-3 rounded-ui-md text-primary hover:bg-primary/5` with `arrow_forward` |
| Collapsed groups | Done, Optional, Notes, Not available: `<details>` with `chevron_right` rotating summary |
| Severity badges | Blocking / Warning / To do (Neutral) / Optional / Note (Info) / Done; "Not available" (`visibility_off`) and "Couldn’t check" (`error`) are Neutral |
| List cell (v2) | `ReadinessBadge` + `text-xs text-on-surface-variant` "n blocking · n warnings"; loading `h-5 w-24 rounded-full bg-surface-container-low animate-pulse` |

**Pattern notes:**
- Readiness is never computed in a component: the Overview calls `GET /api/events/[id]/readiness`, lists call `useReadinessSummary` (one POST per 200 events).
- Fix links come from the rule's `fix.section` (an `EVENT_SECTIONS` key), never invented routes.
- Status is always icon + text; a rule the person can't read says "Not available", never "missing".

### Studio 2.0 content lists: reorder, All events, inspector footer (Feature 035)

File: `src/components/data/{ReorderButtons,AllEventsBadge}.tsx`, `src/components/form/{Field,InspectorFooter,InspectorAssetPicker}.tsx`; pages `src/components/content/*PageV2.tsx`; inspectors `src/components/entities/{Faq,News,Expo,EmergencyContact,SupportContact}Inspector.tsx`
Last updated: 2026-12-01

| Property | Class |
| --- | --- |
| Reorder | `h-8 w-8 rounded-ui-sm text-on-surface-variant hover:text-primary hover:bg-primary/5`, `arrow_upward`/`arrow_downward` 18px, `aria-label="Move <name> up/down"`, disabled `opacity-30`; an "Order" column only while unsearched/unfiltered, plus "Position in …" above the inspector form |
| All events | `StatusBadge.Info` icon `public` "All events"; inspector note `rounded-ui-md border-status-info-border bg-status-info-bg text-status-info-fg text-xs p-3` |
| Type/role badges | `StatusBadge.Neutral` with an icon (Exhibitor `storefront`, Sponsor `workspace_premium`, emergency types), `StatusBadge.Info` (Featured `star`, On access screen `contact_phone`) |
| Inspector form | single column `grid grid-cols-1 gap-4`, `Field` (label, hint, error id), checkboxes `w-4 h-4 accent-primary` in a `fieldset` with an sr-only legend |
| Footer | `InspectorFooter`: primary ("Add …" / "Save changes"), "Save and add another" (new only, where today's page had it), Cancel, right text Delete |
| Thumbnails | `rounded-ui-md object-cover bg-surface-container-low` 40px (36px in list mode); icon placeholder when no image |
| Image grid (Emergency) | `grid sm:grid-cols-2 lg:grid-cols-3 gap-4`; card `rounded-ui-lg border border-outline-variant`; caption input with "Save caption" when changed |

**Pattern notes:**
- Ordered lists have no sortable columns: their order is what the app shows.
- Modals opened from an inspector are portalled to `<body>` and marked `aria-modal` (`InspectorAssetPicker`, `RoomsDialog`).
- Moving an "All events" row asks first: its order is shared by every event.

### Studio 2.0 media grid (Feature 037)

File: `src/components/data/MediaGrid.tsx`; pages `src/components/media/{GalleryPageV2,EventPhotosPageV2,FilesPageV2}.tsx`
Last updated: 2026-12-02

| Property | Class |
| --- | --- |
| Grid | `ul grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3` with `aria-label` |
| Card | `bg-surface-container-lowest border border-outline-variant rounded-ui-lg overflow-hidden`; selected `border-primary ring-2 ring-primary/30`; dimmed (e.g. hidden) `opacity-70` |
| Open button | the whole image and meta area is one `button` with a descriptive `aria-label`; image `aspect-[4/3] object-cover bg-surface-container-low`, lazy |
| Overlay badges | `absolute top-2 left-2`, StatusBadge (Hidden `visibility_off`, Featured `star`) |
| Card actions | outside the open button: `px-2 pb-2 flex gap-1` (ReorderButtons, Feature `h-8 px-2 text-xs text-primary`) |
| View switch | `role="tablist"`, `inline-flex gap-1 p-1 rounded-ui-lg bg-surface-container-low`; active `bg-surface-container-lowest text-primary shadow-elev-1` |
| Drop zone (Files) | page-wide; while dragging `absolute inset-0 border-2 border-dashed border-primary bg-primary/5` with a "Drop to upload" chip |

**Pattern notes:** use a grid where the content is the picture (moderation, curation) and a table for documents. Large previews go in the side panel.

### Studio 2.0 setup pages (Feature 038)

File: `src/components/setup/{ModulesVisibilityPageV2,EventDetailsPageV2}.tsx`
Last updated: 2026-12-02

| Property | Class |
| --- | --- |
| Section card | `bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-4 sm:p-5`; heading `text-sm font-semibold text-on-surface` with `aria-labelledby` |
| Module row | `md:grid` five columns (module · In Studio · In the app · Progress · Open), stacked on phones; `px-4 py-3 border-b border-outline-variant`; column headings `hidden md:grid text-xs font-medium text-on-surface-variant` |
| Toggle | labelled checkbox `h-4 w-4 accent-primary` with the state as text ("In Studio" / "Off", "In the app menu" / "Hidden") and an `sr-only` name |
| Locked | `lock` icon + "Always included", `text-xs text-on-surface-variant` |
| Rule in words | `text-xs text-on-surface-variant` |
| Progress | StatusBadge (Done / Neutral / Blocking) from the readiness report; `max-w-full`, text `truncate`, full text in `title` |
| Preset cards | `role="radiogroup"`; each a `label` with a radio, `p-3 rounded-ui-md border`; selected `border-primary bg-primary/5 ring-1 ring-primary/30` |
| Effect line | `hint` under each control, changing with the value |
| Save bar (063) | `SaveBar` (`src/components/form/SaveBar.tsx`), one component for Event details, App appearance, Wording and Modules & visibility (`layout="column"` for its "What will change" list). `sticky -bottom-4 sm:-bottom-gutter z-10 px-4 py-3`: attached to the scroll area's bottom edge (the negative offset matches the canvas padding; `bottom-0` left a gap that made it float). No card: no corners, side borders or shadow. While content scrolls under it (IntersectionObserver sentinel → `data-over-content`), `.save-bar-glass` (globals.css): `linear-gradient(background/55% → background/92%)` + `backdrop-filter: blur(18px) saturate(160%)` + hairline `border-top outline-variant/70%`; at the end of the form it blends in (transparent, no hairline). Solid `background` with `prefers-reduced-transparency` or without backdrop-filter support; no transition with reduced motion. |
| Platform section (064) | Platform admins only (`isGlobalAdmin`): a group at the end of the sidebar nav, `role="group"` labelled by a sentence-case heading "Platform" (`px-3 pb-1 text-xs font-semibold text-on-surface-variant`, hidden in the rail via `shell-label` / `sidebar-label`), separated by `mt-3 pt-3 border-t border-outline-variant`; items are the sidebar's own link styles. One list, `PLATFORM_NAV` in `src/lib/orgNav.ts` (Organisations, Moderation, Games library), feeds both sidebars and ⌘K (`PLATFORM_DESTINATIONS`, hint "Platform"); active also on detail pages (`isPlatformNavActive`). The organisation switcher no longer holds these links. On/Off cells for organisation switches: On = `bg-primary/10 text-primary` pill with `check_circle` + "On" (sentence case); Off = plain `text-xs text-on-surface-variant` "Off". |
| Guided tour (065) | `TourProvider` (`src/components/tour/TourProvider.tsx`, mounted in `AppShell`, Studio 2.0 only) + definitions in `src/lib/tours/tours.ts`. Highlight: `.tour-spotlight` (globals.css) `fixed rounded-ui-md ring-2 ring-primary` with a `0 0 0 9999px on-surface/30%` dim, 6px padding, pointer-events none; untargeted steps dim with `bg-on-surface/30`. Card: `role="dialog" aria-modal="false"`, 320px, `bg-surface-container-lowest border border-outline-variant rounded-ui-lg shadow-elev-2 p-4`; meta line `text-xs text-on-surface-variant` ("{tour} · n of N", tabular-nums), title `font-semibold`, body `text-sm text-on-surface-variant`; footer: "Skip tour" text button left, `btn-secondary` Back, `btn-primary` Next/Done (focused). Placed right of the target, else below, else above. Escape closes; focus returns. Replays: Settings "Tours" card and ⌘K (Help). Steps: sentence case, title ≤45, body ≤170 characters. |
| Organisation settings: Copilot (065; Studio 2.0 row removed in 071) | `OrgFeaturesSettings` (`src/components/settings/OrgFeaturesSettings.tsx`): platform admins get `CopilotOrgCard` in a 2-column grid under a `font-headline-sm` "Copilot" heading; others a card (`bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-5`) with a `dl` of `OnOffState` rows (`src/components/form/OnOffState.tsx`, shared with the Organisations list) and who changes them. |
| Delete and bin (066) | Delete section at the end of a details page (`DeleteEventSection`, `DeleteOrganisationSection` in `src/components/bin/`): `border border-outline-variant rounded-ui-lg p-5 bg-surface-container-lowest`, `font-semibold` heading "Delete this …", one `text-sm text-on-surface-variant` line on what happens, `btn-danger` with `delete` icon (off with the reason when not allowed). Confirmation: the shared confirm dialog with `typeToConfirm` (name typed, case-insensitive; confirm button off until it matches), `destructive`. After: toast "“Name” is in the bin." with an Undo text button (10 s). Bin page `/portal/bin`: table (name with kind icon, organisation for platform admins, deleted date + who, "Deleted for good" date · "in N days", tabular-nums), `btn-secondary` Restore, `text-error` "Delete now" text button (platform admins). |

**Pattern notes:** setup pages save once from a sticky bar, guard unsaved changes with `useDirtyGuard`, and show the next step after saving ("Saved — next: App appearance"). Each page writes only its own columns, so two setup pages never overwrite each other.

### Studio 2.0 App appearance and Wording (Feature 039)

File: `src/components/setup/{AppAppearancePageV2,WordingPageV2}.tsx`; preview `src/components/portal/EventThemePreview.tsx` (`hero` prop)
Last updated: 2026-12-02

| Property | Class |
| --- | --- |
| Layout | `grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] gap-6 items-start`; preview column `lg:sticky lg:top-4` (below the form on phones) |
| Preview switch | the 037 view switch (`role="tablist"`, Home / Agenda) above the phone |
| Sections | the 038 section card; colours as `w-8 h-8 rounded-full` swatches with the hex in `font-mono text-xs` |
| Image field | `Field` + input + `btn-secondary` "Choose" (asset picker), thumbnail `h-24 w-full rounded-ui-md object-cover` |
| Fallback hints | every field's `hint` says what the app shows when it's empty (§1b) |
| Live sample (Wording) | `rounded-ui-md bg-surface-container-low px-3 py-2 text-sm`, `aria-live="polite"` |
| Save bar | the 038 sticky bar; "Unsaved changes. The preview already shows them." / "Saved — next: …" |

**Pattern notes:** a preview reflects unsaved values; saving is separate. Colours keep the designer's own Apply, stated on the page. Studio 2.0 names for Setup are in `eventAreas.ts` (`V2_SECTION_LABELS`, `V2_MERGED`) and apply only to the v2 sidebar, breadcrumbs and step buttons.

### Sign-in pages and brand marks (Feature 040)

File: `src/components/auth/AuthLayout.tsx`; header mark and product chip in `src/components/shell/AppShell.tsx`
Last updated: 2026-12-02

| Property | Class |
| --- | --- |
| Brand panel | `bg-brand-navy text-white lg:w-[44%]`; glows `bg-brand-orange/25` and `bg-primary/30` with `blur-3xl`; on phones a slim header |
| Mark tile | `w-11 h-11 rounded-ui-md bg-white shadow-elev-1` holding `/brand/icon-192.png` |
| Card | `bg-surface-container-lowest border border-outline-variant rounded-ui-lg shadow-elev-1 p-6 sm:p-8` |
| Fields and buttons | `label`, `input`, `btn-primary w-full justify-center` |
| Product switch (v2 top bar, 051) | `HeaderProductSwitcher` reused with `selected` (the page's product: Planner pages → Planner, attendee-app pages → Bendie, event-wide pages → neither) and `onSwitch`; replaces the read-only product chip; not on the Home (its All/Bendie/Planner filter is the one control); phones use its built-in "Switch product" icon menu in the top bar (the top bar hides its Settings icon below `sm`; Settings is in the drawer footer); the org sidebar no longer has a copy |
| Product cues inside an event (052) | No top-bar switch in events (organisation pages only). Event identity = the two context-strip chips. Page product = the header line. "Planner" nav tags only on both-product events. A missing product = a quiet note under the event menu: `mt-3 mx-1 rounded-ui-md bg-surface-container-low px-3 py-2.5 text-xs text-on-surface-variant`, `info` icon `text-status-info-fg`, title `font-medium text-on-surface` "… isn’t set up for this event" + who can add it; `shell-expanded-only`. The Planner link page is "Planner link & sync" (`link` icon) under Setup, not a footer item. |
| Event sidebar header (053) | "← {organisation}" back link (no separate organisation line); event name `text-base font-semibold`; product chips; the visibility sentence always shown as plain `text-xs text-on-surface-variant` (Planner note `text-[11px]`); then the role as a **neutral** label: `inline-flex rounded-full border border-outline-variant bg-surface-container-low px-2 py-px font-medium text-on-surface-variant` + `person` icon `text-[13px]`, 20px high like the product chips (never product colours). End of the event menu: "+ N more pages you can turn on" (`add_circle`, `h-control px-3 rounded-ui-md text-xs font-medium text-primary hover:bg-primary/5`) when the module choice hides optional pages, then the dismissible "isn't set up" note (`close` button `h-7 w-7 rounded-ui-sm`). Area buttons have no native tooltip. |
| Organisation admin switch cards (054) | `OrgSwitch` (`src/components/form/OrgSwitch.tsx`), used by the "Copilot" card on the organisation admin page (the "Studio 2.0 pilot" card was removed in 071; the grid keeps two columns from `lg`): `role="switch"` `h-6 w-11 rounded-full bg-primary|bg-outline-variant`, knob `h-5 w-5 bg-surface-container-lowest shadow-elev-1`, "On"/"Off" `text-sm font-medium`, "Changed …" `text-xs text-on-surface-variant`. Card: `bg-white border border-outline-variant rounded-[20px] panel-shadow p-5`, loading `h-9 rounded-ui-md bg-surface-container-low animate-pulse`, error line + btn-secondary "Try again". Copilot usage: `tabular-nums` "N of LIMIT tokens", a `role="meter"` bar `h-1.5 rounded-full bg-surface-container` with `bg-primary` fill (`bg-status-warning-fg` at ≥80%), StatusBadge.Warning "N% of the monthly limit used" / StatusBadge.Blocking "Limit reached: paused until next month"; providers line `text-xs text-on-surface-variant`. |
| Copilot drawer messages (054) | `role="alert"` warning box (unchanged); three texts: limit ("This organisation has reached its Copilot limit for this month. A Stawi admin can raise it.", no Try again), busy, unavailable (both with Try again). |
| Import window: Read a document (055) | Third source tab in `CsvImportModal` (Studio 2.0 + Copilot on): tab with `auto_awesome` `text-[14px]` in the existing segmented control; notice `text-xs text-on-surface-variant` with `info` `text-primary`; file input (same classes as Upload file) + textarea `input h-32`; error `role="alert"` `rounded-ui-md border-status-warning-border bg-status-warning-bg text-status-warning-fg`; progress `role="status"` with spinning `progress_activity`. Preview: banner `rounded-xl border border-outline-variant bg-surface-container-low p-3 text-xs` ("Copilot read N rows from …", truncated / not imported lines); extra column "From the document" (`max-w-[260px] truncate`, full quote in `title`); "Check" chip `rounded-full border-status-warning-border bg-status-warning-bg text-status-warning-fg text-[10px] px-1.5` with a `title` explaining it. |
| New event: start from a brief (056) | `BriefPanel` at the top of the Studio 2.0 New event sheet (Copilot on): collapsible `rounded-ui-lg border border-outline-variant bg-surface-container-low p-3`, title with `auto_awesome` `text-primary`; textarea `input h-24`, small file input, btn-primary `text-xs` "Read"/"Read again", `role="status"` progress and summary ("Filled from …: N found, N suggested, N for you to add"), `role="alert"` warning box. `BriefMarker` under each field, icon + words, never colour alone: Found `check_circle` `text-status-done-fg` (with the quote), Suggested `lightbulb` `text-status-info-fg` ("…Check it."), Not in the brief `help` `text-status-warning-fg`. |
| Overview "From your brief" (056) | `BriefCard` above the readiness report: `rounded-ui-lg border border-outline-variant bg-surface-container-lowest p-4`, h2 `text-sm font-semibold` with `auto_awesome`, how-to line `text-xs text-on-surface-variant`, links as btn-secondary `text-xs` ("3 speakers · Speakers →", count `tabular-nums font-semibold`), dismiss `close` `h-7 w-7 rounded-ui-sm`. |
| Import window: Draft with Copilot (057a/b) | Fourth tab in `CsvImportModal` for screens that pass `copilotDraft` (`kind` `'agenda'` on the Agenda, `'production'` on Planner Production; wording per kind in `DRAFT_TEXT`; production adds "Internal: these rows stay in Bendie Planner; attendees never see them."), Studio 2.0 + Copilot on; `edit_note` `text-[14px]`. Instructions textarea `input h-32` (4,000 characters) with an example placeholder, optional "Also use the brief…" checkbox (056), notice line, btn-primary "Draft", progress `role="status"`. Preview banner: "Copilot drafted N rows." + "This is a proposal…"; "N rows repeated sessions the agenda already has, so they were left out"; warnings box `rounded-ui-md border-status-warning-border bg-status-warning-bg text-status-warning-fg` "Check before importing (N):" with a list. No "From the document" column or Check chips for drafts. |
| Copilot proposal card (059) | In the Copilot drawer under the reply: `section aria-label="Proposal: …"` `rounded-ui-md border border-outline-variant bg-surface-container-lowest`; header summary `text-sm font-medium` + StatusBadge in words and icon (Waiting for you `pending` Info · Saved `check_circle` Done · Rejected `block` Neutral · Out of date `history` Warning · Not saved `error` Blocking · Undone `undo` Neutral); items `divide-y` with a tick per item, field label `font-medium text-on-surface-variant`, current value muted, `arrow_forward` `text-primary` before the proposed value, long text clipped at 180 with More/Less; Edit turns values into `input` textareas (field max length); skipped notes `text-[11px] list-disc`; actions btn-primary "Approve (n)" / btn-secondary Edit / Reject + "Nothing is saved until you approve."; after saving "Saved as you…" + Undo (24 h); warning box for errors. Pages refresh through `useRecordsChanged`. |
| Copilot attachments (067a) | `AttachmentChips` (`src/components/copilot/AttachmentChips.tsx`) above the Copilot box: chips `inline-flex rounded-ui-md border border-outline-variant bg-surface-container-low px-2 py-1 text-xs` with a type icon (`description` / `table_chart` / `content_paste`, `text-[16px]`), name (`truncate max-w-[180px] font-medium`, a button when it opens details), size `tabular-nums`, "Reading…" with a pulsing `h-1.5 w-1.5 bg-primary motion-safe:animate-pulse` dot, "Only the start is shared" (with a `title` explaining why), `warning` icon `text-status-warning-fg` with `aria-label`/`title` from `findingsHeadline` when something was found, remove `close` button `h-6 w-6` (`aria-label="Remove …"`). Refused chip uses `border-status-blocking-border bg-status-blocking-bg text-status-blocking-fg`, `block` icon, reason `text-[11px]` below. Findings box (`FindingsList`, `src/components/copilot/FindingsList.tsx`) `rounded-ui-md border-status-warning-border bg-status-warning-bg p-2 text-xs` with a headline that matches what was found (text aimed at the AI, hidden text, or formula cells) and `StatusBadge.Neutral icon="location_on"` per location (never the text itself). Paperclip `attach_file` icon button `h-control aspect-square rounded-ui-sm` left of the box (`aria-label="Attach file"`); document notice `text-[11px]` with `info`; drop overlay `absolute inset-2 rounded-ui-lg border-2 border-dashed border-primary bg-primary/5`. Sent messages list attachment names as `rounded-ui-sm bg-surface-container-lowest/70 px-1.5 text-[11px]` tags. |
| Columns shared with Copilot (067a) | `SheetColumnsPanel` (`src/components/copilot/SheetColumnsPanel.tsx`), opened from a sheet chip: `section rounded-ui-md border border-outline-variant bg-surface-container-lowest p-3 text-xs`, h3 `text-sm font-semibold`, sheet `select` `input h-8 text-xs` when there are several, counts `tabular-nums`; list `divide-y divide-outline-variant/60 max-h-64 overflow-y-auto` with a checkbox `h-4 w-4 accent-primary` + heading `font-medium` + type + "e.g. …" masked samples; sensitive rows locked: `lock` icon, muted, "Not shared (sensitive)", no checkbox. No-heading note `role="note"` in the warning colours. |
| Copilot analysis answer (067b) | `AnalysisAnswer` (`src/components/copilot/AnalysisAnswer.tsx`) under an assistant reply that carries a plan: running `aria-live="polite"` "Counting…" with the pulsing `h-2 w-2 bg-primary motion-safe:animate-pulse` dot (same as "Checking the event…"); error = the drawer's `role="alert"` warning box (`rounded-ui-md border-status-warning-border bg-status-warning-bg text-status-warning-fg text-sm p-3`) + underlined "Try again" only when retrying helps. Result card `rounded-ui-md border border-outline-variant`: header `px-3 py-2 border-b` with figures sentence `text-sm font-medium tabular-nums`, notes `text-xs text-on-surface-variant` (unreadable dates; compare: "Nothing was changed… import screen"), `details` "How this was counted" (`summary` `font-medium text-primary`). Table: `max-h-72 overflow-auto`, `text-xs`, sticky `th` with the DataTable header classes `bg-surface-container-low text-xs font-semibold text-on-surface-variant px-3 h-row-compact`, cells `px-3 h-row-compact tabular-nums truncate max-w-[16rem]` (full value in `title`), first 50 rows then "First 50 of N shown". Empty: "None." `text-sm text-on-surface-variant`, no table, no buttons. Actions row `border-t px-3 py-2`: "Show these" and "Download as CSV" use the drawer link-button style `h-8 px-2.5 rounded-ui-md border border-outline-variant text-xs font-medium text-primary hover:bg-primary/5` (icons `arrow_forward` / `download` `text-[14px]`). "Checked:" line says "event lists (counting)". |
| "Showing N from Copilot" chip (067b) | `CopilotSelectionChip` (`src/components/copilot/CopilotSelectionChip.tsx`), first item in a list page's toolbar when opened from "Show these" (Participants, Tasks, Vendors, Flights, Hotels, Speakers): `inline-flex h-8 rounded-ui-md border border-primary/30 bg-primary/5 text-xs font-medium` with `auto_awesome` `text-primary text-[14px]`, count `tabular-nums`, `role="status"`, "Clear" `h-6 px-1.5 rounded-ui-sm text-primary hover:bg-primary/10` (sr-only "Copilot selection"). Search and filters still apply inside the selection; Clear shows the whole list; the selection is read once (gone after reload). |
| Copilot "Where this goes" card (067c) | `SortCard` (`src/components/copilot/SortCard.tsx`) under an assistant reply that carries a sort, before its proposal cards: running `aria-live="polite"` "Sorting…" with the pulsing `h-2 w-2 rounded-full bg-primary motion-safe:animate-pulse` dot; error = the drawer's `role="alert"` warning box + underlined "Try again". Card `section aria-label="Where this goes"` `rounded-ui-md border border-outline-variant`; header `px-3 py-2 border-b` title `text-sm font-medium` + "Nothing is saved until you approve or import it." `text-xs text-on-surface-variant`; ignored-instructions note `mx-3 mt-2 rounded-ui-sm border-status-warning-border bg-status-warning-bg text-status-warning-fg text-xs px-2 py-1.5` with `warning`. Groups `ul divide-y divide-outline-variant`, each `li px-3 py-2 space-y-1`: label `text-sm font-medium` + StatusBadge in words and icon (To review `rate_review` Info · Done · Can’t add `block` Neutral · Nothing new `check` Neutral) + "from …" `text-xs truncate`; counts line `text-xs text-on-surface-variant tabular-nums` joined with " · "; notes `text-xs text-status-warning-fg` with `info`; `details` "Already there (N)" (`summary` `font-medium text-primary`, list `max-h-48 overflow-auto`, label `font-medium text-on-surface` then field “current” → “incoming”; no actions). Buttons use the drawer link-button style (as 067b) with `arrow_forward` (Review → import window) or `arrow_downward` (Review profile changes → scrolls to and focuses the proposal card, reduced-motion aware). Footer `px-3 py-2 border-t text-xs text-on-surface-variant`: sensitive columns placed by the browser, "ID numbers weren’t read", values left out, `details` "Not imported (N)" `list-disc pl-4`. |
| Import window: from Copilot (067c) | `CsvImportModal` with `copilotRows` opens straight on the preview (existing `origin: 'copilot'` banner): "From Copilot: N rows from …" + "Copilot placed these rows from what you shared. Check them before importing: nothing is saved until you import."; row numbers follow Copilot's order. Same preview, warnings and Import button as a file. |
| Setup mode step header (060) | `StepHeader` above the page content (Studio 2.0, Guided build on, page in a step): `section aria-label="Guided build: step N of M, Label"` `mb-4 rounded-ui-lg border border-outline-variant bg-surface-container-low px-4 py-3`; "Step N of M" `text-xs font-medium` · label; StatusBadge Done / Neutral "N to do" / Blocking "N blocking"; up to two open items `text-sm` with `arrow_right` (blocking: `error` `text-status-blocking-fg` + sr-only "(blocking)"); Copilot suggestion chips `rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1 text-xs font-medium text-primary` with `auto_awesome` (fill the Copilot box, never send); Back btn-secondary `text-xs` with `arrow_back` + Next btn-primary `text-xs` "Next: Label" with `arrow_forward`. |
| Finish panel (060) | On the Overview when every step is done and nothing blocks: `rounded-ui-lg border border-status-done-border bg-status-done-bg px-4 py-4`, h2 `text-base font-semibold text-status-done-fg` with `task_alt` "Every step is done"; one sentence; btn-primary "Publish on Event details" + btn-secondary "Turn off guided build". The Copilot never publishes. |
| Product not set up (051) | Non-modal dialog under the switch (`absolute top-full mt-2 sm:w-96`; phones `fixed inset-x-4 top-[72px]`), `bg-surface-container-lowest border border-outline-variant rounded-ui-lg shadow-elev-2 p-4`; `info` icon `text-status-info-fg`; title "{Product} isn’t set up for {event}", one sentence on what it adds and who can add it; btn-secondary "Stay here" + btn-primary "Go to Planner/Bendie events"; Escape/outside click close, focus moves in and returns |
| Product bar (v2 header) | `absolute inset-x-0 -bottom-px h-0.5`, `bg-product-{…}-dot`, `transition-colors duration-motion-base ease-motion-standard` |

**Pattern notes:** `brand-navy` / `brand-orange` are only for brand surfaces (sign-in panel, marks). Product colours stay markers, never actions.

### Everyone — cross-product people list (Feature 041)

File: `src/components/people/EveryonePageV2.tsx`
Last updated: 2026-12-02

| Property | Class |
| --- | --- |
| Table | `DataTable.Root` + `DataTable.Body`, own filter bar above (037 view switch + search) |
| Status cells | StatusBadge with icon + text: In the app (Done/Info), Linked (Done `link`), Not linked (Neutral `link_off`), No flight (Warning `flight`), Hotel (Done/Neutral `hotel`) |
| Read-only panel | `RightPanel.Portal`; sections `border-t border-outline-variant pt-4`, heading `text-sm font-semibold` with a right-aligned owning-page link `text-xs font-medium text-primary`; rows `dl grid grid-cols-[6rem_minmax(0,1fr)] text-sm` |
| Planner note | info box `border-status-info-border bg-status-info-bg text-status-info-fg` when Planner details can't be read |

**Pattern notes:** read across products, write on the owning page. Unknown data shows "Unknown", never a guessed value.

**Feature 042 addition:** Team & access uses the same table; `AccessBadge` (`src/components/people/AccessBadge.tsx`) shows Planner access as Done `key` "On · Viewer/Manager/Custom", Neutral `block` "Off" or Neutral `hourglass_empty` "Not set up yet". The page header tile uses `bg-product-planner-bg text-product-planner-fg` (a Planner page marker).

---

### Form presentation: dialog or side panel (Feature 043)

File: `src/components/portal/FormModal.tsx` (`FormPresentation`), set in `EventWorkspaceV2`
Last updated: 2026-12-02

| Property | Value |
| --- | --- |
| Dialog (default) | today's centred modal: `bg-white rounded-[20px] panel-shadow p-5`, backdrop `bg-black/40` |
| Panel | the 031 `RightPanel.Portal` (400 px docked ≥1280 px, sheet below); same form children |
| Discard | any typing marks the form changed; `data-ignore-dirty` boxes don't; ✕/Escape/backdrop ask "Discard your changes?" |
| Guard | panel mode registers `useDirtyGuard` while open (the page behind stays usable) |

**Pattern notes:** every Studio 2.0 event page uses panel mode (Planner first, then the remaining Bendie pages): forms up to `max-w-2xl` → 400 px panel, `max-w-3xl` → 560 px (`size="wide"`), `max-w-4xl`+ stay dialogs (room editor, breakout assignments, theme designer). New forms should still be written as inspectors; panel mode is the bridge for existing `FormModal` forms.

---

### Planner tables and transport board (Features 044–045)

Files: `src/components/planner/{PlannerPeopleTableV2,StageItemsTableV2,PlannerTaskTableV2,LogisticsTablesV2,TransportBoardV2,plannerTableParts}.tsx`
Last updated: 2026-12-03

| Property | Value |
| --- | --- |
| Tables | `DataTable.Root` + `DataTable.Body`; filters via `FilterTabs` (the 037 view switch) + search; secondary columns hide when the panel is docked |
| Inline controls | wrapped in `CellControls` (clicks don't open the row); stage ticks `StageToggle` (labelled "<Stage>: <item>", "when · who" line); notes `NotesCell` |
| Open record | `useRecordAddress` (`?participant/item/task/flight/booking=`), history API, waits for a restored record to open |
| Board | movement card `bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-4`; vehicle columns `grid [grid-template-columns:repeat(auto-fill,minmax(220px,1fr))]`, `rounded-ui-md border p-3`; drop target `border-primary bg-primary/5` (allowed: `border-dashed border-primary/50`) |
| Chips | two lines: name (`font-medium truncate`, `title`) + Boarded, then Move… / Unassign; `cursor-grab` when draggable |
| Occupancy | StatusBadge Done / Warning "full" / Blocking "over" / Neutral (empty) |

**Pattern notes:** drag is an enhancement; every move has a button. Keep text on its own line in narrow columns.

**Run of show (046):** day sections (`bg-surface-container-lowest border rounded-ui-lg p-3`, heading `text-sm font-semibold`); rows `flex gap-3 px-3 py-2.5 rounded-ui-md`, time column `w-[92px] tabular-nums`; layer tags Agenda = StatusBadge.Info, Production = `bg-product-planner-bg text-product-planner-fg` pill; parallel tracks nested `ml-6 border-l-2 border-outline-variant pl-3`; "Internal notes" = StatusBadge.Warning `lock`; open row `bg-primary/5 ring-1 ring-primary/30`.
**Org Home (047a):** metric tiles `bg-surface-container-lowest border border-outline-variant rounded-ui-lg px-4 py-3`, icon `text-[22px] text-primary`, value `text-xl font-semibold tabular-nums`; sections same card with `h2 text-sm font-semibold px-4 pt-3 pb-2`; rows `border-t border-outline-variant px-4 py-2.5 hover:bg-surface-container-low/60`; product tags = `product-*-bg/fg` pills `text-[11px]`; readiness = StatusBadge (Blocking / Warning / Done); product filter = FilterTabs.
**People | Teams tabs (047b):** link tabs styled like FilterTabs (`inline-flex gap-1 p-1 rounded-ui-lg bg-surface-container-low`; current `bg-surface-container-lowest text-primary shadow-elev-1`, `aria-current="page"`), in a `nav` above the page heading. Teams = DataTable with no row open; explicit text buttons (`h-8 px-2 rounded-ui-sm text-xs font-medium`, Manage members `text-primary`, Delete `text-error`) in both the table and the phone list.
**Library and Activity (047c):** Library = MediaGrid (037) with actions under the card (Copy link `text-primary`, Delete `text-error ml-auto`, `h-8 px-2 rounded-ui-sm text-xs`); Activity = one `ul` card (`bg-surface-container-lowest border border-outline-variant rounded-ui-lg divide-y`), rows are disclosure buttons (`px-4 py-3`, `aria-expanded`), details `bg-surface-container-low/40` as a `dl`; filters = DataTable.Filter with a text Reset; errors = DataTable.Error with Retry; page heading `font-headline-md` like the other org pages. **072 update (2026-12-17):** Library has no "managed by Stawi" state any more: org admins, event organisers and platform admins see the grid and Upload; anyone else gets `DataTable.Empty icon="lock"` "Only organisation admins and event organisers can use the Library" and no Upload, with the subtitle shortened to "Images shared across your organisation." (`useLibraryAccess`). Library is hidden in the sidebar and ⌘K for them (`m.showLibrary`), like Activity. Delete is rendered only for org admins and platform admins (`useOrgAdmin`). Activity has no "kept by Stawi" state either; it is reached by org admins only, and anyone else who opens `/portal/activity-log` sees the page heading plus `DataTable.Empty icon="lock"` "Only organisation admins can see this" with one line pointing to each event's own Activity page (no Retry, no action). Hidden, not disabled: Activity in the sidebar, ⌘K and the header bell.
**Guided build (048a):** sidebar switch (`role=switch`, track `h-5 w-9 rounded-full bg-primary|bg-outline-variant`, knob `bg-surface-container-lowest shadow-elev-1`), progress text `text-xs` + bar `h-1.5 rounded-full bg-surface-container-low` / fill `bg-primary`; steps are SHELL_ITEM links (current `SHELL_ITEM_ACTIVE`, `aria-current="step"`), icons check_circle `text-status-done-fg` / error `text-status-blocking-fg` / radio_button_*; right-hand status `text-[11px] text-on-surface-variant`.
**Create sheet (048b):** right sheet `fixed inset-y-0 right-0 w-full sm:w-[480px] bg-surface-container-lowest shadow-elev-3` (shell-sheet-in), backdrop `bg-on-surface/40`; header `font-headline-sm`, body `px-5 py-4 space-y-5`, footer `border-t` with btn-secondary + btn-primary; product radios `rounded-ui-md border px-3 py-2.5` (selected `border-primary bg-primary/5 ring-1 ring-primary/30`, radio_button icons), named by label with the description linked; "More options" disclosure with `aria-expanded`.
**Export (048c):** `btn-secondary` with `download` icon ("Exporting…" while busy) beside the page's Import/Add buttons; disclosure panel `absolute right-0 mt-1 w-56 p-1 bg-surface-container-lowest border border-outline-variant rounded-ui-md shadow-elev-2`, options `h-control px-3 rounded-ui-sm text-sm hover:bg-surface-container-low` (Excel first, then CSV), note `text-[11px] text-on-surface-variant` "The whole list, as you can see it."
**Command palette (048d):** header trigger `h-10 rounded-ui-md border border-outline-variant bg-surface-container-low text-sm` with `kbd` (`text-[11px] border rounded-ui-sm`), icon-only on phones; dialog `top-[10vh] max-w-xl rounded-ui-lg shadow-elev-3 border`, search row `h-12` with Esc kbd; group headings `text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant`; options `px-2.5 py-2 rounded-ui-md`, active `bg-primary/10` + `keyboard_return` icon; explanation rows `info` icon `text-status-info-fg`, not selectable.
**Studio 2.0 pilot (049a), retired in 071:** the invitation, the admin card and the account-menu toggle are deleted (one layout, no per-organisation switch). History: invitation banner (current layout) `rounded-ui-lg border border-primary/30 bg-primary/5 px-4 py-3` with `auto_awesome` icon, btn-secondary "Not now" + btn-primary "Try Studio 2.0"; admin card "Studio 2.0 pilot" with a `role=switch` (`h-6 w-11 rounded-full bg-primary|bg-outline-variant`), On/Off label and "Changed …" stamp.

---

## Not Yet Captured

These exist and are in active use but haven't had their classes extracted into this registry yet — capture with `/imprint [filepath]` the next time each is touched:

`CsvImportModal` (Feature 021 options and Feature 023 steps captured above; the base pick/preview/result shell is not), `AssetPickerModal`, `Avatar`, `CreateEventModal`, `CreateOrganizationModal`, `CreateTeamModal`, `AddPersonModal`, `EditProfileModal`, `TeamMembersModal`, `EventAssignmentsDropdown`, `ComingSoonPanel` (currently unused dead code — confirm before deleting or wiring it up).

### Access note: a page that isn't for this person (Feature 072)

Files: `src/app/portal/activity-log/page.tsx`, `src/components/org/LibraryPageV2.tsx` (shell: `DataTable.Empty` → `Message` in `src/components/data/DataTable.tsx`)
Last updated: 2026-12-17

| Property         | Class |
| ---------------- | ----- |
| Background       | `bg-surface-container-lowest` (from `DataTable.Empty`) |
| Border           | `border border-outline-variant` |
| Border radius    | `rounded-ui-lg` |
| Icon             | `icon="lock"`, `material-symbols-outlined text-5xl text-on-surface-variant/40 mb-3` |
| Text — primary   | title `font-medium text-on-surface`: "Only organisation admins can see this" / "Only organisation admins and event organisers can use the Library" |
| Text — secondary | one line `text-sm text-on-surface-variant mt-1 max-w-md mx-auto`: where to go or whom to ask |
| Spacing          | `py-10 px-4` (from `Message`); page heading above as usual (`font-headline-md text-headline-md text-on-surface`) |
| Hover state      | none (no button) |
| Shadow           | none |
| Accent usage     | none |

**Pattern notes:**
- Use when a signed-in person can open a page's address but the page isn't for their role. Title = "Only <who> can <see this / use the X>"; one sentence on what to do instead. No action button, no Retry, no "managed by Stawi" wording.
- Hide the page's entry points (sidebar and ⌘K) for the same people, decided once in the header model (`m.showActivity`, `m.showLibrary`) and read by `OrgSidebar` and `CommandPalette`. Hidden, not disabled; hidden while the check runs.
- Don't fetch the page's data for them (the Activity page mounts its reader only for admins).
- While the role check runs: the page's normal skeleton, never the note (avoids flashing "Only …" at people it is for).
- Keep the heading; shorten any subtitle that describes actions the person can't take (Library: "Images shared across your organisation.").
- The check is display-only; the database rules enforce. If the check itself fails, show the page and let the rules decide (Library's `useLibraryAccess`) rather than locking out someone it is for.

### Icon sizes (fix, 2026-12-04)

The Material Symbols stylesheet is imported at the top of `src/globals.css` in a cascade layer (`layer(icon-font)`), so its `font-size: 24px` is only the default and size classes on `.material-symbols-outlined` (`text-[18px]`, `text-sm`, …) apply. Before this, every icon rendered at 24px whatever its class. Size icons with a class; don't use inline font sizes.
