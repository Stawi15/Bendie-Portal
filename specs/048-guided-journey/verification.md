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

# Verification: 048b Create sheet

Test environment. **No event was created:** the browser checks answer `POST /api/events/create` themselves, pointing at the existing Summit, because 048b doesn't change the server's create step. The app can't delete events, so a real create would leave a permanent test event.

## Static (2026-12-03)
- tsc and lint clean; vitest 271/271; `next build` passes (worktree).
- `CreateEventModal` keeps all of its state and logic. The only logic change is `handleSave`'s optional `{ modulesSkipped }`; the current layout's button now calls `handleSave()` explicitly.

## Browser (`evidence/checks-048b.json`): 17/17
- **The sheet:** "New event" opens it with name, when and products; location and modules are collapsed; focus starts inside it.
- **Validation:** an empty name, no product, and an end before the start each show an inline message, and nothing is sent. All problems show at once.
- **Drafts:** Escape closes and keeps the draft; reopening offers Continue / Discard; Continue restores what was typed; the draft is cleared after creating.
- **What's sent:** name, dates, time zone, products and a duplicate-protection key, with no modules (every module shown). With More options: the location, both products, the chosen modules, and a fresh key.
- **After creating:** it lands on the Overview with Guided build on.
- No page errors. Phone width: the sheet fills the screen, no sideways scroll. The current layout keeps the 4-step dialog.

Found and fixed during checks:
- The product options' names ran label and description together ("BendieThe attendee…"). Each is now named by its label, with the description linked.
- With no product chosen, Create showed only the product message. It now shows every problem at once.

Note: the Events page pre-selects its product context (Feature 006 hint, unchanged). The Home passes none.

## Walk-through (~6 min per layout), against 048a
2 differences per layout, all pages captured mid-load. The provider move (ShellProvider around CreateEventProvider) changed nothing visible.

## 048b review fixes
1. **One sheet behaviour.** RightPanel.Portal's focus-in, focus-return and Escape handling moved verbatim into `useSheetBehaviour` (`src/components/shell/RightPanel.tsx`); the only change is `ref` added to its effect dependencies. The create sheet uses it, so it now also:
   - returns focus to the button that opened it;
   - leaves Escape to any dialog open above it.
2. **End-to-end create with a test-only clean-up.** `docs/bendie-revamp/tools/cleanup_test_event.py` deletes events a check created. It refuses unless:
   - the environment is the test project;
   - the name starts with "ZZ" and the event was created in the last 24 h;
   - the event uses Bendie only.
   - **Found on the way:** deleting an event directly fails (23503). The content-audit trigger logs each cascaded child row against the event being deleted. The tool therefore deletes the event's own rows first, then the event, and checks it's gone. This is probably also why the app has no event delete.
   - The first attempt left "ZZ048b E2E create" behind. The fixed tool removed it, along with its members, products and audit rows.

Rerun: 20/20. New checks:
- C7b: focus goes back to "New event";
- E1: a real Bendie-only create lands on the new event's Overview with Guided build on;
- E2: the clean-up removes it.

Afterwards the test database had no ZZ events and no orphaned audit rows.

Walk-through rerun: current layout, no differences; Studio 2.0, one page captured mid-load.

# Verification: 048c Export

Test environment. One travel entry ("=ZZ048c test flight") was added through the Travel page and deleted through it. Afterwards the test database had 0 travel rows (checked). Downloaded files were checked, then deleted from the scratch folder.

## Static (2026-12-03)
- tsc clean; lint clean on new files (three warnings already in the members and travel pages); vitest 276 (+5 in `src/lib/export/export.test.ts`); `next build` passes (worktree).

## Browser (`evidence/checks-048c.json`): 12/12
Expected counts come from the test database: Summit 8 speakers, 10 sessions, 32 members.
- **Speakers:**
  - Excel is a real .xlsx named `studio-test-summit-2027-speakers-YYYY-MM-DD.xlsx`, with a frozen header and 9 rows;
  - CSV has 9 rows, starting Name, Email;
  - the choices close with Escape and focus returns to Export.
- **Agenda CSV:** 11 rows; local "YYYY-MM-DD HH:MM" times in start order.
- **Attendees CSV (org admin):** 33 rows, with Email and Phone (contacts allowed).
- **Travel:**
  - CSV has the entry with the attendee's name;
  - the title "=ZZ048c…" came out as "'=ZZ048c…", so formula protection works end to end;
  - Excel has the header and the entry;
  - the entry was deleted through the page.
- **Event staff:** no attendee export (they can't open the attendee list).
- Phone: the choices fit, no sideways scroll. Current layout: no Export on these pages. No page errors.

## Walk-through (~6 min per layout), against 048b
- **Studio 2.0:** no differences.
- **Current layout:** one page captured mid-load.

## 048c review fixes
2. **Export what's on screen.** When the list is filtered (search, filters, or the Agenda's day chips), the Export choices start with "Shown (N)" (the default) or "All (M)". Without a filter it's the whole list, as before. Travel has no list filter, so it stays whole-list. This is on Speakers, Agenda and Attendees.
3. **CSV byte-order mark.** Exported CSVs start with a UTF-8 byte-order mark (`toCsv`), so Excel on Windows shows accented names correctly. Other CSV downloads in the app are unchanged. Unit test: vitest 277.

Rerun: 16/16. New checks:
- X9: the file starts with EF BB BF;
- X10: a speaker search offers Shown/All, and Shown exports only the matching rows;
- X11: All exports every speaker;
- X4b: the Agenda opens on one day and the default "Shown" exports that day's 6 sessions, while All gives all 10.

Afterwards the test database had 0 travel rows and no ZZ events. Not re-walked: the change is confined to the Export choices, which the walk-through doesn't open.

# Verification: 048d Command palette

Test environment only; no data was changed. Recent is kept in the browser.

## Static (2026-12-04)
- tsc and lint clean; vitest 283 (+6 in `src/lib/palette/items.test.ts`); `next build` passes (worktree).
- The current layout's header is untouched: `HeaderActions` only gains an optional `search` element, which TopHeader doesn't pass.

## Browser (`evidence/checks-048d.json`): 19/19
- **Opening and closing:** the header button opens the palette with focus in the search. Esc closes it and focus returns. ⌘K / Ctrl K opens it.
- **Go to:** "agen" puts this event's Agenda first, and Enter opens the real page.
- **Records:**
  - "wanjiku" finds the speaker Dr. Wanjiku Test;
  - "opening key" finds the session, which opens in the Agenda inspector (`?session=`).
- **Explanations:** "flights" on the Bendie-only Summit shows "Logistics (Bendie Planner): Bendie Planner isn’t enabled for this event". It isn't selectable or highlighted.
- **Actions:** "add sess" offers Add session, which opens the new-session inspector. New event opens the create sheet.
- **Events:** the other event (tester) is listed, and choosing it opens it.
- **Recent:** before typing, it shows the pages just visited.
- **Help:** Keyboard shortcuts lists ⌘K, the arrows, Enter and Esc.
- **Unsaved changes:** with an edited Event details form, choosing Home asks first; Stay keeps you there with your text.
- No page errors. Phone: the search icon opens the palette and it fits the screen. Current layout: today's "Search experiences" box, no palette.

Found and fixed during checks: when the only results were explanations, the first one was highlighted (and announced) although it can't be chosen. Now nothing is highlighted and Enter does nothing.

## Walk-through (~6 min per layout), against 048c
- **Studio 2.0:** only the Home greeting's time of day ("Good morning" today).
- **Current layout:** two pages captured mid-load / an existing 406.

## 048d review fix
2. **An attendee picked in the palette now opens them.** The Attendees page reads `?member=<user_id>`. It filters the list to that person, highlights their row (`aria-current`) and scrolls to it, then removes the parameter from the address. Nothing opens for editing, and the page is otherwise unchanged. Rerun: 20/20 (new K16).
