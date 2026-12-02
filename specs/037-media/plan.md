# Plan: Media in Studio 2.0

| Part | Files |
|---|---|
| Domain modules | `src/lib/media/gallery.ts` (load via `/api/events/[id]/gallery` + member contacts; hide/unhide and delete via `/gallery/[postId]`; filters); `eventPhotos.ts` (list/create/update/delete/feature, validation, order via `content/order`); `files.ts` (bucket, list/upload/signed URL/remove, name sanitising, size/extension, search/type filter, `sameNameExists`) |
| Shared grid | `src/components/data/MediaGrid.tsx` (cards are buttons; `selectedId`; 2/3/4 columns; optional footer slot per card for actions) |
| v1 | `components/media/{Gallery,EventPhotos,Files}PageV1.tsx`: today's pages, verbatim apart from the module calls; routes become layout switches |
| v2 | `GalleryPageV2` + `GalleryPostInspector`; `EventPhotosPageV2` + `EventPhotoInspector` (`InspectorAssetPicker`); `FilesPageV2` (`DataTable`, drop zone, replace confirmation) |
| Tests | vitest for the module rules; browser checks per page (ZZ037 data removed afterwards); fast walk-through against the 036 reference |

Constitution v2.0.0: ✅ brownfield (v1 verbatim) · ✅ domain modules, client passed in · ✅ no DB change · ✅ no new permissions · ✅ tokens and badges · ✅ scope (no bulk, no drag).
