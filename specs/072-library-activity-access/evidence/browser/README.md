# 072 browser checks (T010, T013, T015, T021) — 2026-12-17

Run: `python3 evidence/browser/check072.py evidence/browser` against a :3450 production build of the worktree, Bendie TEST.
Raw results: `results.json`. Screenshots: `<role>_<step>.png`. No IDs or emails recorded.

| Check | Org admin | Org staff | Event organiser (no org membership) |
|---|---|---|---|
| Sidebar Activity / header bell / ⌘K Activity | shown / shown / shown | hidden / hidden / hidden | hidden (no-access page) |
| Library: upload works, image listed | yes | yes | n/a — Studio admission needs an org membership (Feature 003 middleware) |
| Library Delete shown | yes | no | n/a |
| /portal/activity-log | full list, names shown (own uploads + deletes) | "Only organisation admins can see this", 0 audit-log requests | no-access page, 0 audit-log requests |
| Pick a Library image on an event page (News) | yes | — | n/a |
| Teams page loads | — | yes, no error | — |
| Console errors | none | none | none |

Clean-up (T013): the org admin deleted every zz072 image in the app; TEST afterwards: 0 files, 0 records.

Found during the check and fixed (US3): `ActivityPageV2` still showed the Feature 050
"Organisation activity is kept by Stawi for now" screen to anyone who wasn't a platform admin, so org admins saw
"29 entries" but no list. The branch was removed; the rerun shows the list.

Open: the organiser path in the browser (pickers on the 6 event pages) can only be tried by an organiser who also
holds an organisation membership, because Studio only admits users with one. The DB rules for organisers are proven
in `evidence/rls-checks.md`.
