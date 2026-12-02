# Verification: 041 People — Everyone

Test environment only.

**Test data:** two synthetic Planner participants were added to the Tester event through the app's own Participants route:
- "ZZ041 Linked Admin", whose email is the Stawi test admin's in capitals, to prove the case-insensitive match;
- "ZZ041 VIP Guest", with no email.

Both were removed through the app afterwards (DELETE returned 200 and left 0 event links). The app's remove keeps the global passenger record by design, so **two unlinked passenger rows (ids 1 and 2, "ZZ041…") remain on the test Planner database**. Deleting them by SQL was declined; the app doesn't show them anywhere.

## Static (2026-12-02)
- tsc clean; lint clean on the changed files; vitest 233 (+5 `everyone.test.ts`, +1 v2 extra section).
- `next build` passes (worktree).

## Browser (`evidence/checks.json`): 15/15
| Area | Checks |
|---|---|
| Navigation | Everyone first under People and current; breadcrumb People › Everyone; the current layout has no entry |
| List | counts (3 people · 2 in the app · 2 participants · 1 linked); an exact email in different case links; no email → Not linked, "Not in the app"; travel No flight / No hotel |
| Filters | Not linked, Both, No flight; search by email |
| Panel | Profile, App access, Participant and travel; "Linked by email to their app account"; links to Attendees & access and Participants; `?person=` in the address (confirmed on the screenshot, as the check's condition was loose) |
| Bendie-only event | app columns only, no Planner filters |
| Others | phone 390 px list with no sideways scrolling; event staff page loads; no page errors |

## Walk-through (production build, parallel, ~5.5 min), against 040
- **v1:** 252/252; 1 difference (a 390 px Planner logistics capture mid-load).
- **v2:** 252/252; 2 pages captured mid-load (Summit Agenda / Event photos for org admin, heading "Event").

## Review fixes (2026-12-02, approved "fix 1-3 then merge")
| # | Finding | Fix |
|---|---|---|
| 1 | Copilot didn't know Everyone | Copilot's page search includes Studio 2.0-only pages; "everyone" is no longer an ignored word. Test: "show me everyone at the event" → "Open Everyone". |
| 2 | A second person sharing an email showed no reason | The panel says "Not linked: <name> has the same email and is already linked to that participant…" (`sharesEmailWith`, unit-tested) |
| 3 | Planner-only events showed attendee-app wording | Without Bendie, the App access column, the "In the app" filter and the App access panel section are hidden; non-team rows show "—"; the count reads "in the event team" |

Re-checked: tsc, lint, vitest 234, build in a worktree; browser 8/8 (`evidence/checks-recheck.json`; no new Planner data was created). Fixes 2 and 3 are covered by unit tests and code review only: the browser can't show them without a shared-email pair or a Planner-only test event, and creating either would leave more unlinked passenger rows.
