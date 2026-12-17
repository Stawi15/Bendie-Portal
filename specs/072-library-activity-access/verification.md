# Verification — 072 Library, Activity and Teams access

Date: 2026-12-17 · Environment: Bendie TEST (`baqivpboykobrqlxxoph`) · Build: production build of branch
`072-library-activity-access` on :3450 (scratch worktree). Evidence contains no IDs, emails or passwords.

## What was checked

| Check | How | Evidence |
|---|---|---|
| Rules before the change | Read-only pre-check query (the production pre-check) on TEST: 23 rows, matching the contract's "Before" set | [evidence/before-policies.md](evidence/before-policies.md) |
| Migration applied (twice, by the developer) | Post-check → 10 new / 0 old / 2 helpers; full policy list after | [evidence/after-policies.md](evidence/after-policies.md) |
| Rules per role | SQL role checks (switching to each person's identity, all rolled back) for platform admin, org admin, staff, event organiser, attendee, signed out, and an organiser of a binned event | [evidence/rls-checks.md](evidence/rls-checks.md) |
| Studio as org admin, staff, organiser | Playwright on :3450: nav entry points, Library upload/Delete, Activity page, picking on an event page; clean-up through the app | [evidence/browser/](evidence/browser/README.md) |
| Organiser on all 6 pickers | Same, organiser with a temporary attendee membership (approved; removed afterwards) | [evidence/browser-organiser/](evidence/browser-organiser/README.md) |
| Library narrowed (2026-12-17) | Migration re-applied twice; SQL rerun with org admin, member without organiser role, organiser, attendee; browser rerun for org admin and the member | [evidence/rls-checks.md](evidence/rls-checks.md) (rerun section), [evidence/browser-narrowed/](evidence/browser-narrowed/README.md), [evidence/production-org-roles.md](evidence/production-org-roles.md) |
| Teams | Org admin creates, edits members, deletes a test team; staff and attendee views (approved; removed afterwards) | [evidence/us5/](evidence/us5/README.md) |
| Platform admin unchanged | Walk-through (`WALKTHROUGH_ROLES=stawi_admin`) compared with 071's converge run | [evidence/walkthrough/](evidence/walkthrough/), [evidence/walkthrough-run.log](evidence/walkthrough-run.log) |
| Code | `tsc --noEmit` clean, `vitest run` 509/509 tests pass (rerun after the ActivityPageV2 fix), ESLint clean on changed files, `next build` exit 0 | [evidence/build.log](evidence/build.log) |

TEST after all checks: 0 Library records, 0 `org-assets` files, 0 teams, 0 team members, 0 excursion categories on
the Summit, no test image saved on the event, the test organiser has no organisation membership.

## Results by requirement

| Req | Result | Where shown |
|---|---|---|
| FR-001 see Library | Pass — org admin and organiser list it (SQL, rerun after narrowing); Library page and all 6 pickers list it (browser) | rls-checks; browser; browser-organiser |
| FR-002 upload, own org only | Pass — upload works for org admin and organiser; as someone else, into another org's folder or record: refused | rls-checks; browser |
| FR-003 delete: org admins only | Pass — member, organiser and attendee delete 0 rows; org admin deletes record and file in the app | rls-checks; browser (clean-up) |
| FR-004 attendees can't list; links work | Pass — attendee and signed out list 0; bucket stays public | rls-checks |
| FR-005 Activity read: org admins only | Pass — org admin reads own org only; staff, organiser, attendee read 0 | rls-checks; browser |
| FR-006 no direct inserts; automatic logging continues | Pass — only the platform admin can insert; triggers record uploads, deletes and team changes with the person's name | rls-checks; browser; us5 |
| FR-007 entry points hidden | Pass — sidebar, ⌘K, bell: shown for org admin, hidden for staff and organiser | browser; browser-organiser |
| FR-008 "Only organisation admins can see this" | Pass — shown to staff and organiser, 0 audit-log requests | browser; browser-organiser |
| FR-009 Delete shown only to deleters | Pass — org admin sees Delete; staff and organiser don't | browser; browser-organiser |
| FR-010 Teams read: staff only; writes unchanged | Pass — staff see the team without manage buttons; attendee sees none; org admin create/edit/delete work | rls-checks; us5 |
| FR-011 platform admin unchanged | Pass — see SC-006; SQL checks show platform admin still reads, inserts and deletes everywhere | walkthrough; rls-checks |
| FR-012 rerunnable; TEST first; 4 roles | Pass — applied twice on TEST; checked with org admin, staff, organiser, attendee | after-policies; rls-checks |
| FR-013 production pre-check + runbook migration 6 | Done — runbook §2 migration 6 with pre-check, post-check and order; §4 smoke test; rollback | `specs/062-rollout/runbook.md` |
| FR-015 plain members can't use the Library | Pass — member without an organiser role: list 0, record and file upload refused, Teams still readable (SQL); Library hidden in their sidebar and ⌘K; a direct visit shows "Only organisation admins and event organisers can use the Library" with a short subtitle and no Upload (browser) | rls-checks (rerun); browser-narrowed |
| FR-014 records updated | Done — schema-reference changelog + §11 + old note marked resolved; architecture storage row and access note; ui-registry | `context/` |

## Results by success criterion

| SC | Result |
|---|---|
| SC-001 | Pass — org admin and organiser uploaded (staff uploaded too before the narrowing, which is now refused by design); org admin and organiser picked on event pages; no console errors |
| SC-002 | Pass — Activities (upload in picker selects and closes), Excursions, Expo, News, Event photos, App appearance |
| SC-003 | Pass — every break attempt in rls-checks refused or returned nothing |
| SC-004 | Pass — "Test Org Admin added an image to the Library" with the file name |
| SC-005 | Pass — 0 entry points for staff and organiser |
| SC-006 | Pass — platform-admin walk-through: 80 visits, all 200, 0 console errors; the same 48 pages as 071's converge run, and 47 identical. The one difference (an event's Attendee Travel) is timing: 071's screenshot caught the loading skeleton, 072's the loaded page (its "error_text" flag comes from the guided-build "1 blocking" text, as on other loaded pages) |
| SC-007 | Pass — second application on TEST: no error, post-check unchanged |

## Found and fixed during verification

- `ActivityPageV2` still had the Feature 050 "Organisation activity is kept by Stawi for now" state for anyone not a
  platform admin, so org admins saw "29 entries" but no list. Removed (recorded on T015).

## Change after review (2026-12-17)

- Production has 307 `member` rows, 287 of which only attend events (evidence/production-org-roles.md). The developer
  narrowed the Library to org admins and event organisers (FR-015); Teams reads stay with owner/admin/member.

## Notes for rollout

- Studio admits only users with an organisation membership (Feature 003 middleware, unchanged). An event organiser
  with no organisation membership can't open Studio, so they can't reach the pickers. One with any membership, even
  attendee, can.
- Production order: pre-check → migration 6 → post-check → deploy the code (runbook §2).
