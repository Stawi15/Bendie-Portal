# Verification: 035 Content lists in Studio 2.0

Test environment only. Test rows were prefixed ZZ035 and removed through the UI. A read-only SQL check confirmed none are left, and that the Summit event is back to no welcome message of its own and no access-screen contact, as before. One intended data change: the FAQ move test rewrote one Summit FAQ section's order numbers as a clean 0, 1, 2… sequence, keeping the same order.

## Static (2026-12-01)
- tsc clean; lint 0 errors / 28 warnings (unchanged); vitest 177 passed (+10: `order.test.ts` 5, `infoCenter.test.ts` 5).
- `next build` at the 035 head: passes.
- Each v1 page was moved with its rendered markup identical, checked by diffing the JSX against the original route. Differences: FAQs' suggested sections now come from a shared constant (same values); Info centre's welcome card is now a shared component with the same markup.

## Browser checks, Studio 2.0 (`evidence/checks.json`), 55/58
| Page | Result | Covered |
|---|---|---|
| FAQs | 11/11 | section filter and "Add to <section>", required messages, added at the end of its section, move up within the section, unsaved-changes guard, order hidden while searching, delete |
| Expo | 8/9 | Save and add another keeps sponsor, "All events" note, added at the end, sponsor filter (order hidden), move up, image library Escape closes only the picker, delete. **E1 failed on a script assumption:** the Summit event had no expo entries, so the empty state (no filters) showed |
| News | 7/7 | Save and add another keeps themes, **published time unchanged after re-save**, feature from the row, featured filter, delete |
| Emergency | 11/11 | required message, add with type badge, type filter, move up, delete; safety images: required, add two, move up, caption edit, delete |
| Info centre | 7/9 + 5/5 | two contacts in a group, move within the group, access screen needs phone or email, public-visibility warning, exactly one access-screen contact, delete. **I1 failed** on a script text match, and the welcome part threw because the test event has no welcome bullets. A separate welcome run passed 5/5: shared default shown; saving creates the event's own; revert removes it |
| Phone (390 px, org admin) | 6/6 | no sideways scrolling on all five pages; no page errors |

## Walk-through (production build, parallel), against the 034 reference
- **v1:** 252/252 visits, 0 access differences. Screenshots: 89 same, 7 differ. All 7 are organisation Home pages (3 responsive sizes, Bendie, Planner, root) and the Summit activity log. Their only differences are the Recent Activity entries from these tests and the time-of-day greeting (data).
- **v2:** 252/252 visits, 0 access differences.

## Current-layout bugs found (not changed here; to fix on a branch from `main`)
1. **Emergency contact types:** the current Emergency page offers Police, Ambulance, Fire and Venue. The database's `emergency_contact_type` enum accepts only `general`, `medical` and `security`, checked on test and production read-only. Saving any of the four fails, and the user sees a generic error. The Studio 2.0 inspector offers only the three accepted values (`SAVEABLE_CONTACT_TYPES`).
2. **News published time:** the current News page converts the stored time to the form via UTC (`toISOString().slice(0, 16)`) but saves it as local time. So opening and re-saving an article outside UTC moves its published time, by 3 hours in Nairobi. The Studio 2.0 inspector uses the local-time helper; N3 confirms there's no shift.

## T017 Review and converge (2026-12-01)

| # | Finding | Severity | Outcome |
|---|---|---|---|
| R1 | The FAQs, News, Expo and Emergency modules had no unit tests | Important | Fixed: `content.test.ts` (14 tests: validation, payloads, filters, CSV parsers, the News local-time round trip, saveable emergency types) |
| R2 | The read-only role wasn't checked | Minor | Checked: event staff editing an FAQ is refused by the database, a clear message shows, and the typed text is kept (X7) |
| R3 | An unsaved safety-image caption wasn't guarded | Minor | Fixed: `useDirtyGuard` on the caption card. Leaving asks first (X4); after saving it doesn't (X5) |
| R4 | Expo import gave every row the same position | Minor | Fixed in v2: rows keep their spreadsheet order at the end of the directory, and can be moved straight away (X1–X3). v1 is unchanged |

Browser re-check 9/9 (`evidence/checks-fixes.json`); test rows removed (read-only SQL check). Tests 191; tsc clean; lint 0 errors.

Converge: FR-001–FR-014 all map to code; no tasks appended.
