# 072 T010 — event organiser in the browser (2026-12-17)

Run with `ONLY_ROLES=event_organiser ORGANISER_PICKERS=1 python3 evidence/browser/check072.py evidence/browser-organiser`.
With the developer's approval the test organiser was given a temporary **attendee** membership of Studio Test Org
(Studio only admits users with an organisation membership — Feature 003), then it was removed again.

| Check | Result |
|---|---|
| Activity in sidebar / bell / ⌘K | hidden / hidden / hidden; direct visit shows "Only organisation admins can see this", 0 audit-log requests |
| Library page: Upload | works (image listed); no Delete button |
| Picker — Activities | upload from inside the picker works; it selects the new image and closes (by design) |
| Picker — Excursions (temporary "ZZ072 check" category, deleted after) | lists 2, picks |
| Picker — Expo / News / Event photos / App appearance (hero) | lists 2, picks |
| Console errors | none |

Nothing was saved to the event (forms left unsaved; events row has no test image). The org admin deleted the test
images afterwards. TEST afterwards: 0 assets, 0 files, 0 excursion categories, organiser memberships 0.
