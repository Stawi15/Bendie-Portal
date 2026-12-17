# 072 T037 — Library narrowed to org admins and event organisers (2026-12-17)

`ONLY_ROLES=org_admin,org_staff python3 evidence/browser/check072.py evidence/browser-narrowed` on a rebuilt :3450, TEST,
after the developer re-applied the migration. Raw results: `results.json`.

| Check | Org admin | Staff tester (org member, event role staff — organises no event) |
|---|---|---|
| Library in sidebar / ⌘K (rerun after T039) | shown / shown | **hidden / hidden** |
| Library subtitle (direct visit) | full ("Upload them here…") | short: "Images shared across your organisation." |
| Library | grid, Upload works, Delete shown | "Only organisation admins and event organisers can use the Library", no Upload, no images (`org_staff_library.png`) |
| Activity: sidebar / bell / ⌘K | shown | hidden; page shows "Only organisation admins can see this", 0 audit-log requests |
| Pick a Library image on News | works | — |
| Teams page | — | loads, no error (members still read Teams) |
| Console errors | none | none |

The organiser's browser path is unchanged by this narrowing (they qualify through their event role); the SQL rerun in
`rls-checks.md` shows the same organiser results. Clean-up: the org admin deleted the test image; TEST 0 assets, 0 files.

Rerun after T039–T040 (Library hidden for non-users, short subtitle): same run, same results otherwise; TEST afterwards 0 assets, 0 files.
