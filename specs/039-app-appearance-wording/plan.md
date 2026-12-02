# Plan: App appearance and Wording

| Part | Files |
|---|---|
| Domain | `src/lib/setup/appearance.ts` (pure): the App appearance and Wording field lists, the payload builders (empty → null), the fallback texts, and the preview hero model (`previewHero(form, event)` applies §1b fallbacks). Tests in `setup.test.ts`. |
| Preview | `EventThemePreview`: optional `hero` prop `{ title, subtitle, imageUrl, categoryLabel, themeLabel, themeIcon }`. Without it, the output is the same as today. |
| v1 | `components/setup/{HeroPageV1,ThemePageV1,TerminologyPageV1}.tsx` verbatim; the routes become layout switches. |
| v2 | `AppAppearancePageV2` (form + sticky preview + colours via `ThemeDesignerModal` + `AssetPickerModal`); both `/hero` and `/theme` render it (`/theme` scrolls to Colours). `WordingPageV2`. Both use `useDirtyGuard`, the 038 rights check (`canEditEventSettings`) and the "Saved — next" link. |
| Journey (v2 only) | `src/lib/eventAreas.ts`: `V2_SECTION_LABELS` (basics → Event details, hero → App appearance, terminology → Wording), `V2_MERGED` (theme → hero), `v2Label`, `v2Steps`. Applied in `EventSidebar` (labels, theme hidden, hero active on /theme), `EventBreadcrumbs`, and the v2 step nav (`EventWorkspaceV2` passes adjusted previous/next). v1 untouched. |

**Decisions**
- Colours keep the designer's own Apply (it already has previews, presets and readability checks). The page save covers text and images. Both are stated on the page.
- No redirect for `/theme`: it renders the same page, so old links keep working (doc 35 "same routes").

Constitution v2.0.0: ✅ brownfield (v1 verbatim) · ✅ pure domain module, tested · ✅ no DB change · ✅ no new permissions · ✅ tokens · ✅ scope (no new fields).
