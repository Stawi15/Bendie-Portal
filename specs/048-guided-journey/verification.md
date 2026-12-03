# Verification: 048a Guided build

Test environment only; no data was changed. The switch is stored in the browser.

## Static (2026-12-03)
- tsc and lint clean; vitest 271 (+8 in `src/lib/guided/steps.test.ts`); `next build` passes (worktree).
- **The readiness read is lifted verbatim** from ReadinessPanel into `useEventReadiness` (diff: none). Its one addition is `enabled`.

## Browser (`evidence/checks-048a.json`): 20/20
- **The default works:**
  - the Summit's creator (org admin) gets the rule applied (the event is "ready with warnings", so off);
  - someone who isn't the creator gets off.
- **When on:**
  - the steps replace the area menu, with progress and All pages;
  - journey order, ending with Go-live check, which agrees with the readiness API;
  - the page shown is the current step (Event details; Go-live check on the Overview);
  - a step opens its real page and becomes current;
  - moving between pages refreshes the checklist.
- **The choice is remembered** after a reload, both on and off. All pages turns it off and brings the menu back.
- The Overview readiness panel still loads.
- A failed read shows "Couldn’t load the checklist" with Try again, which recovers.
- The collapsed sidebar shows the steps as icons with names. No sideways scrolling at 1100 px or on a phone.
- The current layout has no switch. No page errors.

## Walk-through (~6.5 min per layout), against 047c
- **v1:** noise only (one page captured mid-load; an existing 406 on Info Center).
- **v2:** all 32 differences are the platform admin on "tester", which they created and which isn't ready, so Guided build is on by default as designed:
  - 30 pages gained the walk-through's `error_text` flag. It matches the blocking step's icon, whose name is "error" in the icon font, so the flag is test noise.
  - Event details (the first event page after sign-in) was captured mid-load at 17 s.
- **Timing (median event page):** platform admin 3.7 s → 4.2 s, org admin 4.9 s → 5.2 s, event staff unchanged. The extra time is the readiness read on each page change. For a Planner event it includes the slow Planner reads (see the review).

## 048a review fixes
1. **Speed:**
   - The checklist refreshes 1.5 s after a page change, so the page's own data loads first. It skips the refresh if the checklist refreshed less than 5 s ago.
   - A pending refresh survives effect re-runs.
   - The creator's default is kept in the browser session, so later page loads don't read readiness just to decide it.
   - Switching on makes one read instead of two.
2. **"All pages"** shows the normal menu without changing the setting. "Guided build steps" goes back to the checklist.

Rerun: 22/22 (new checks: G16, no readiness read on reload for the creator's default; G9/G9b, All pages and back).
- **Test-script note:** with Playwright's synchronous API, request events are delivered only during a Playwright call. G7 now waits with `wait_for_timeout`.
- **Measured:** the refresh fires about 1.5–2 s after the page change.

Walk-through rerun, median Studio 2.0 event page (047c → 048a → 048a fixed):
- platform admin: 3.7 s → 4.2 s → **3.2 s**;
- org admin: 4.9 s → 5.2 s → **4.8 s**;
- event staff: 2.4 s → 2.4 s → **2.1 s**.

The remaining differences are pages captured mid-load.
