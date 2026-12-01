# Implementation Plan: Content Lists in Studio 2.0

**Branch**: `035-content-lists` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Note**: Templates copied by hand. Architect decisions confirmed by the developer on 2026-12-01. This builds on the 031 list-editing contract and the 033 additions (`useRecordParam`, the RightPanel Escape rule, `focusLatestModal`).

## Summary

The five Content list pages move to the Studio 2.0 table and inspector, and the current layout stays as it is.

- **Domain modules** `src/lib/content/{faqs,news,expo,infoCenter,emergency}.ts`. Each holds:
  - types;
  - list, create, update and delete, taking the caller's client;
  - validation, with today's messages;
  - the CSV columns, samples and parser, moved verbatim;
  - the import row;
  - the pure search and filter.
- **`src/lib/content/order.ts`:** `reorderWithin(rows, id, dir, groupOf?)` gives a clean `display_order` sequence (0, 1, 2…) for the moved row's list or section. `saveOrder(client, table, updates)` writes it.
- **Shared UI:**
  - `components/form/Field.tsx`: the labelled field with hint and error, extracted from SpeakerInspector, which then uses it;
  - `components/form/InspectorFooter.tsx`: save, save-and-add-another, cancel and delete;
  - `components/data/ReorderButtons.tsx`: ↑/↓ with labels, disabled at the ends;
  - `components/data/AllEventsBadge.tsx`.
- **Pages:**
  - `components/content/<Type>PageV1.tsx`: today's page, verbatim, with only its data calls and parser imports changed;
  - `<Type>PageV2.tsx`: the table, filters and inspector, with `useRecordParam('<param>')`;
  - `components/entities/<Type>Inspector.tsx`: react-hook-form with `resolverFrom(validate…)` and `useDirtyGuard`.

  The routes become layout switches.
- **Info centre:** the welcome card moves verbatim into `WelcomeMessageCard` (shared by both layouts) and its data calls into `infoCenter.ts`. The access-screen sequence moves verbatim into `saveSupportContact`: untick, save, restore on failure, unique-violation message.
- **Emergency:** v2 shows a contacts table and a safety-images grid as tabs. Images get add, caption edit and reorder. Caption edit is new; the table already supports it.
- **News time:** v2 uses the local-time helpers from `agenda.ts` (`toLocal`), so the published time no longer shifts. The v1 bug is left as it is and flagged for a fix on `main`.

## Technical context

- **Stack:** as 033. No new dependency, no schema or RLS change.
- **Tables:** `faqs`, `news_items`, `expo_spaces`, `info_content`, `support_contacts`, `emergency_contacts`, `emergency_images`.
- **Tests:**
  - vitest for each module: validation, parsers, filters, `reorderWithin`, the payload builders, and the access-screen sequence with a stub client;
  - a browser script for each page in v2 (test data seeded with ZZ035 rows and removed through the UI);
  - the fast walk-through, v1 and v2, against the 034 reference.

## Constitution check (v2.0.0)

| Principle | Check | Result |
|---|---|---|
| I Brownfield | v1 pages are moved verbatim with only their data calls swapped. Every capability is listed in the spec (FR-002) | ✅ |
| II Architecture | One domain module per content type, with the caller's client. Shared UI is extracted only where there are two or more callers | ✅ |
| III DB safety | No schema change | ✅ |
| IV Security | RLS is unchanged. The access-screen contact keeps its public-visibility warning | ✅ |
| V UI consistency | 031/033 patterns, StatusBadge, tokens. Badges are icon plus text | ✅ |
| VI Scope | Media and Engagement are deferred. The v1 News time bug is flagged, not fixed here | ✅ |
| VII Docs | ui-registry, progress tracker, contract addendum | ✅ |
| VIII Verification | Unit tests, browser checks, the fast walk-through, build, `/review` | ✅ |

**Gate: PASS.**

## Complexity tracking

| Deviation | Why |
|---|---|
| Caption edit on safety images in v2 | Without it, the only way to fix a caption is to delete the image and add it again. The column already exists, and the current layout is unchanged |
| ↑/↓ reorder on Expo and Emergency, which have no order UI today | The architect decision (FR-006): the app already shows these in `display_order` order |
