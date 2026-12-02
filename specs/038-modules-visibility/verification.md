# Verification: 038 Modules, visibility and Event details

Test environment only. The checks change the Summit event and then change it back. Its values (status, app menu, Chats, modules, name, audience fields) were read before the run, and SQL confirmed afterwards that they match. Saving modules stores an explicit list where there was none (null), so the list was reset to null by SQL after each run.

## Static (2026-12-02)
- tsc clean; lint 0 errors (warnings unchanged); vitest 220 (+11 `src/lib/setup/setup.test.ts`); `next build` passes.
- v1 Basics was moved verbatim. The only line that differs from the original route is the function name.

## Browser (`evidence/checks.json`): 28/28
| Area | Checks |
|---|---|
| Modules & visibility (v2) | sidebar link, no dialog; categories, with no Planner group on a Bendie-only event; Always included is locked; app rules in words; progress from readiness; status explained; change summary in words (Studio, readiness, app, Chats); leaving asks first; save; the sidebar drops FAQs straight away; status change is in the summary and asks first, naming the consequence; cancel keeps the change unsaved; restored |
| Event details (v2) | three sections; the saved preset is detected; a preset sets three fields; effects explained; In-house copy; a hand edit moves the preset; nothing to save once values are back; name validation; "Saved — next: App appearance" |
| Refusal | event staff: today's permission message, changes kept |
| Phone | 390 px, no sideways scrolling; no page errors |
| v1 | Basics unchanged (menu checkboxes, Save Changes); the Manage modules dialog is still there |

**Found and fixed during checks:**
1. The first save on a never-configured event listed one readiness line per module. It now shows one line per outcome.
2. Long progress badges ran into the Open link. They now truncate, with the full text on hover.
3. Networking showed "—" because a "doesn't apply" check was picked before the real count. The page now prefers an applicable result.

## Walk-through (production build, parallel, 6 min), against the 037 reference
- **v1:** 252/252 visits. Headings, redirects and status are the same. Two differences: one Planner logistics capture at 1024 px, and the known intermittent "Failed to fetch" on /portal, which appears on different roles in each run.
- **v2:** 252/252 visits. Re-run after resetting the Summit's modules, because the first run picked up my test's saved list. One difference: Tester › Activities was captured while still loading (skeletons); that page is unchanged.
