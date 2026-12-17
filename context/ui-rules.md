# UI Rules

Concise rules for building Bendie Portal UI, derived from the patterns already live across the 16 event-section pages and shared components. Keep new pages indistinguishable in style from existing ones.

---

## Font

Plus Jakarta Sans via `next/font/google`, applied at the root layout as `--font-plus-jakarta-sans`. Never introduce a second font family.

---

## Layout

- One layout (Feature 071): `AppShell` — a global top bar, a sidebar and a canvas (breadcrumbs, page, Previous/Next). See "Studio 2.0 App Shell (Feature 030)" in `ui-registry.md`.
- Org-level pages: `OrgSidebar` + canvas.
- Event pages: `EventSidebar` (event areas, from `EVENT_SECTIONS[].area`) + canvas, rendered by `EventWorkspaceV2` from `useEventWorkspace()`. (The old horizontal tab bar and floating "Next" button were removed in 071.)
- Every event-section page starts with a `<SectionHeader sectionKey="..." />` (icon badge + title + description, driven by `eventSectionMeta.ts`) inside a `mb-6` wrapper, followed by one primary content card.

---

## Cards

The single content card per page:

```
bg-white border border-[#E4EAF0] rounded-[20px] panel-shadow p-6 sm:p-8 space-y-6
```

Grid layout inside a card for form fields: `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5`, with fields that need more room spanning `sm:col-span-2 lg:col-span-4` (or fewer columns as appropriate). A `pt-2 border-t border-outline-variant` divider separates the save button from the fields above it.

Never use a colored card background — always white, with color carried by text/icons/badges/buttons inside.

---

## Section Header

Every content page uses the same header shape — don't hand-roll a page title:

```tsx
<SectionHeader sectionKey="basics" />
// or with a dynamic description:
<SectionHeader sectionKey="facilitators" desc={`${count} facilitators`} />
```

Backed by `SectionIconBadge` (a colored rounded-square icon, colors/icon sourced per-section from `EVENT_SECTIONS` in `eventSectionMeta.ts`) plus a `font-headline-md text-headline-md` title and `text-body-sm font-body-sm text-on-surface-variant` description.

---

## Typography Hierarchy

| Use                          | Classes                                          |
| ------------------------------ | --------------------------------------------------- |
| Page/section title             | `font-headline-md text-headline-md text-on-surface` (or `-lg` for the event name in the tab-bar header) |
| Body/description text          | `font-body-sm text-body-sm text-on-surface-variant` |
| Form labels                    | `.label` (`text-label-sm text-on-surface-variant`)  |
| Field hints                    | `.hint` (`text-xs text-on-surface-variant/70`)      |
| Metric/stat numbers            | `text-xl font-semibold text-on-surface tabular-nums` (see `OrgHomeV2`'s summary figures; `MetricCard` was removed in 071) |

Always pair a `text-*` size token with its matching `font-*` weight class (they're defined together in `tailwind.config.js` — see `ui-tokens.md`).

---

## Forms

- Plain `useState` per page, one form object, one `set(field)` curried handler per input type (text/select/textarea vs checkbox) — this is the established pattern (`basics/page.tsx`, `theme/page.tsx`). Do not introduce `react-hook-form` for a single page unless the form is genuinely complex enough to need field-level validation — it's an installed but unused dependency, not yet an established convention here.
- Load current data in a `useEffect` keyed on `eventId` (from `useParams`), show a pulse skeleton (`animate-pulse h-96 bg-surface-container-low rounded-[20px]`) while loading.
- Save via a `handleSave` async function calling `supabase.from(...).update(...)`, with a `saving` boolean disabling the button and swapping its label to `"Saving..."`.
- Always confirm success/failure with `react-hot-toast` (`toast.success(...)` / `toast.error(error.message)`) — never fail silently, never show a raw Supabase error object.
- Textareas that accept free text should disable Grammarly's inline UI (`data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false"`) — established in `basics/page.tsx`, prevents Grammarly's overlay from clashing with the styled textarea.
- **Records in a list are created and edited in a right-hand Inspector; short standalone tasks use a Sheet** (constitution v2.0.0, Principle V). The Inspector keeps the list's filters, selection and scroll, and closing it never discards typed input without confirmation. **`FormModal` (`components/portal/FormModal.tsx`) remains the correct pattern on any page that hasn't been migrated yet** — don't mix Inspector and FormModal on the same page.
- **How a list page is migrated (Feature 031, reference implementation: Speakers):**
  - The route file switches on the layout choice. The Studio 2.0 layout gets the new page; the current layout keeps the old page (and its `FormModal`) unchanged until rollout.
  - Lists use `components/data/DataTable`: search and filters run through pure domain functions before the table, and the table only sorts. Header sort cycles ascending → descending → off. Columns marked `priority: 'secondary'` hide when the table area is under about 800px, so there's never sideways scroll. Below 768px the table renders as a list.
  - Records open in `RightPanel.Portal`: docked beside the list at ≥1280px and a focus-trapped sheet below. Escape and the close button close it, and focus returns to the row.
  - The open record lives in the address as `?<entity>=<id>|new` (e.g. `?speaker=…`). Back closes it, reload and links reopen it, and other parameters are kept.
  - Every inspector form registers with `useDirtyGuard(isDirty)`. Anything that moves away from a record calls `useNavigationGuard().confirmLeave()` first, whether that's close, switching rows, add, or code-driven navigation. In-app links, Back and reload are covered by the guard and the page's address handling. The prompt is always "Discard changes?" with "Discard" / "Keep editing".
  - Status is a `StatusBadge` variant (icon + text), never colour alone.
  - Rules (validation messages, search fields, display order) live in the domain module, never in the component.
- **Never an inline panel rendered above the list.** An inline panel appears at the top of the page/tab regardless of which item was clicked — for a long list, editing something near the bottom yanks the page back to the top with no visual link to what was clicked, which reads as a bug, not a feature. (This is why FormModal became the rule on 2026-08-19; the Inspector solves the same problem while keeping the list in view.) Single-entity pages with no list (`basics`, `hero`, `theme`, `terminology`) don't need either — their one form is always visible in its natural position.

---

## Buttons

Use `.btn-primary` / `.btn-secondary` / `.btn-danger` from `globals.css` — never rebuild button styling inline. Primary for the main save/confirm action per card, secondary for cancel/alternate actions, danger for destructive actions (delete, revoke).

---

## Color Pickers

Current pattern (Theme Colors page): a native `<input type="color">` swatch (40×40px, borderless) next to a live-updating preview block and a `.input`-styled hex text field, both bound to the same state value. `react-color` is installed but not used — don't introduce it without a reason; the native picker + hex field is the working convention today.

---

## Empty / Loading States

- Loading: `animate-pulse h-96 bg-surface-container-low rounded-[20px]` block in place of the content card.
- Empty states inside a section (e.g. no facilitators yet): keep them minimal — muted text (`text-on-surface-variant`) plus a CTA button if there's an obvious next action.

---

## Status Badges

Event status pills (draft/published/active/completed/archived) use `EVENT_STATUS_LABELS` / `EVENT_STATUS_PILL_CLASSES` from `src/lib/portalLabels.ts` — a shared lookup, not per-page hardcoded strings/colors. Follow the same "shared lookup table" pattern for any other status-driven badge you add.

---

## Do Nots

- Never use raw Tailwind color classes (`bg-blue-500`, `text-gray-600`) for portal chrome — use the tokens in `ui-tokens.md`.
- Never introduce a second icon set alongside Material Symbols Outlined.
- Never show a raw Supabase/JS error message to the user beyond `error.message` in a toast — no stack traces, no raw error objects rendered in the UI.
- Never build a new inline add/edit panel above a list — use the Inspector (migrated pages) or `FormModal` (pages not yet migrated). This was a real, recurring bug across 8 pages (fixed 2026-08-19) before it was written down here.
- Never remove focus (`outline-none`) without a visible replacement. Keyboard focus is shown by the global rule in `globals.css`; new components that need it explicitly use `.focus-ring` (the single shared utility — constitution v2.0.0, Principle V).
- Never add motion without a reduced-motion fallback. Use the `duration-motion-*` / `ease-motion-*` tokens; the global `prefers-reduced-motion` rule makes them instant. Don't animate frequent, routine admin actions.
- Never communicate status or product by colour alone — status badges pair the `status-*` tokens with their icon and a text label; product tags (`product-*`) are for tags only, never actions.
- Never skip the `event_id` scoping check when writing — every mutation on this page must be scoped to `eventId` from `useParams`, not a stale/cached value.
- Never build a new "page title" pattern — always route through `SectionHeader` for event-section pages.
