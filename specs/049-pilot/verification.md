# Verification: 049a Per-organisation switch

## Database (test project only)
- The developer applied `supabase/migrations/studio2_organization_pilot.sql` to the **test** project (2026-12-04). My own attempts through the tool were declined.
- **Checked:**
  - RLS is on, with the policies `organization_studio2_select` (SELECT) and `organization_studio2_write_admin` (ALL);
  - the stamp trigger exists;
  - the columns are `organization_id, enabled, changed_at, changed_by`.
- The stamp recorded the platform admin who changed it.
- **Production:** not applied; the developer does this when the pilot reaches a client.

## Static (2026-12-04)
- tsc and lint clean; vitest 285 (+2 in `src/lib/studio2Rules.test.ts`); `next build` passes (worktree).

## Browser (`evidence/checks-049a.json`): 15/15
- **Platform admin:**
  - the organisation page has the "Studio 2.0 pilot" switch, starting Off;
  - they use Studio 2.0 even with it off;
  - turning it on shows On and when it changed.
- **Switch off (org admin):**
  - with Studio 2.0 saved in their browser, they're moved back to the current layout;
  - no "Try the new layout";
  - a `?shell=v2` link doesn't switch them;
  - no invitation;
  - a direct write to the table with their own sign-in is refused by the database.
- **Switch on:**
  - the current layout shows the invitation ("Studio 2.0 is ready for Studio Test Org…");
  - "Try the new layout" is in the account menu;
  - "Try Studio 2.0" switches layout, and "Back to the current layout" is offered;
  - after going back, the invitation doesn't return;
  - event staff keep Studio 2.0.
- No page errors.

Test-script notes:
- The first run left the switch on, so the second run's "turn on" click turned it off. The script now starts from off.
- Closing the account menu by clicking at a fixed point could land on a sidebar link; it now clicks the menu's backdrop.

**Pilot stage 1:** Studio Test Org is left **on** in the test project (`enabled = true`).

## Walk-through (~6 min per layout), against 048d
- **Current layout:** two pages with an existing 406 console message; no other differences.
- **Studio 2.0, first run:** the greeting's time of day, plus 4 single-page timeouts (one per role, on different pages). The server log showed 6 "fetch failed": the server lost its connection to the test database. Opening those pages directly as each role loaded them normally in 1.5–2.5 s.
- **Studio 2.0, rerun:** no differences apart from the greeting, and no new "fetch failed". So the timeouts were a network blip, not 049a.

# Verification: 049b Before/after measurements

**Tool:** `docs/bendie-revamp/tools/baseline.py`. **Results:** `docs/bendie-revamp/baselines/2026-12-04/` (`baseline.md`, `baseline.json`).

**Setup:** a production build against the test project; org admin of Studio Test Org (the pilot organisation); 1440×900; median of 5 runs.
- Each J1 run created a real Bendie-only "ZZ049b" event, deleted afterwards with the test clean-up tool. The test database had 0 ZZ events afterwards (checked).
- The current layout's Studio 2.0 invitation was dismissed in the measuring browser, so it didn't affect timings.

## Results
- **J1 Create an event:** about the same time (1.8 s in both). Studio 2.0 needs half the clicks (2 vs 4) and no extra choices (0 vs 1); the same 3 typed fields.
- **J8 Readiness shown:** Studio 2.0 is slower, 3.6 s vs 2.2 s. The Studio 2.0 Overview computes the full readiness report on the server (every rule, the same as the guided build). The current Dashboard counts sections in the browser.
- **Page load (until requests stop):** Studio 2.0 is 0.5–1.4 s slower on every page. **LCP** (the main content shown) is 0.5–1.3 s in Studio 2.0, under the 2.5 s target, about 0.1–0.2 s behind the current layout. **CLS** stays at 0.08 or lower.
- **Accessibility (serious + critical):**
  - Studio 2.0 has fewer on Home (1 vs 3) and Event details (3 vs 6).
  - Agenda is the same (2).
  - **Attendees has 41 in the current layout and 44 in Studio 2.0.** It's the same page in both: an unlabelled role drop-down on every row (`select-name`) and low-contrast role badges (`color-contrast`).
  - Studio 2.0 Home has 1 `scrollable-region-focusable`.
- **Planner Participants:** 11.6 s vs 13.7 s to load. That's the known Planner slowness (047a) in both layouts.

Times from one laptop compare the two layouts; they aren't absolute targets. Time to find a feature, and how sure people felt about what to do next, are for the organiser sessions (049d).

# Verification: 049c Errors and speed (Sentry)

**Project:** `bendie-studio` (stawi-experiences, EU region `de.sentry.io`), created 2026-12-04 at the developer's request. The DSN and `NEXT_PUBLIC_SENTRY_ENVIRONMENT=test` are in `.env.test.local`, which git ignores.

## Static
- `@sentry/nextjs` ^11.23.0 added. npm skipped install scripts for the existing `fsevents` / `unrs-resolver`, its new default; no change for them.
- tsc and lint clean; vitest 289 (+4 in `src/lib/sentryScrub.test.ts`); `next build` passes. No `withSentryConfig` wrapper; source maps are deferred.
- **Found while building:** Sentry 11 no longer has `sendDefaultPii`. Its new `dataCollection` collects user info, cookies, headers, bodies, query values and AI content **by default**. Every category is now set off explicitly, with our own scrubbing (`scrubEvent`, `scrubBreadcrumb`) as a second layer.

## End to end (test environment → Sentry)
A test error was thrown in each layout on two pages ("…for jane.doe@example.com"), then read back from Sentry:
- **Arrived** in `bendie-studio`, environment `test`.
- **Tags:** `studio_layout` v1 / v2 correct; `studio_org` is Studio Test Org's ID; `studio_page` follows navigation (`/portal/bendie/events`, then `/portal/people`).
- **Privacy:** the message reads "…for [email]"; `user.email` and `user.ip` are empty.
- **Page speed:** page loads arrive, with LCP and CLS as `ui.webvital.*` records.

**Fixed during the check:**
- The layout and page tags were set only after hydration, which is too late for the first page load. They're now set at startup (`initialScope`, from the cookie and the address).
- Later updates went to a lower-priority scope, so the first value stuck. Updates now go to the same scope.

**Note:** page loads are named "Pageload", not by route (route names need the `withSentryConfig` build wrapper). Compare pages with the `studio_page` tag instead.

## Walk-through with Sentry on (~6 min per layout), against 049a
- **Current layout:** one existing 406 console message on Expo.
- **Studio 2.0:** two pages captured mid-load.

Nothing else changed. The walk-through itself sent several hundred page loads to Sentry, because test samples 100% of them.

## 049b/c review fixes
2. **Extra background work in Studio 2.0.** A request trace on one page showed what Studio 2.0 adds: link prefetching (pages linked from the sidebar and breadcrumbs, loaded ahead of time), a Copilot availability check (≈0.4 s on the server), a repeated org-admin check, each with a sign-in lookup, and two readiness reads on the Overview (≈0.8 s each) when the guided build is deciding its default. Now:
   - readiness reads started within 2 s share one request (panel + guided build);
   - Copilot availability is reused for 10 min per event;
   - org-admin answers are shared for 30 s per organisation ("no" and failures aren't kept).

   **Result:** 4 page changes inside an event made **0** repeated Copilot, readiness, org-admin or sign-in requests. A fresh page load starts from scratch, so the remaining gap there is prefetching plus one Copilot check, and neither holds up the visible page. LCP was already under target.
3. **Accessibility.** axe now finds **no serious or critical issues** on Attendees (was 44) or Home (was 1). The changes:
   - the role drop-down on each row is named "Role for <name>", and the filter is named "Filter by role";
   - secondary text (emails, "Already a speaker", the footer) uses full-strength colour;
   - the shared `.hint` style is full-strength in both layouts (it was 3.98:1 against a 4.5:1 minimum);
   - the Home people table can be scrolled with the keyboard.
4. **Sentry sampling.** Page-speed sampling is 20% in every environment, overridable with `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE`. Automated test runs no longer send every page load.

Static: tsc clean; vitest 289/289; `next build` passes.

# Verification: 050 Pilot decisions, and a re-measurement after the 049b/c fixes

## 050 browser checks: 8/8
- **The ZZ045 van with trip history:** Delete says "This vehicle has trip history, so it’s kept to preserve that history. Set its status to show it’s not in use instead." The van stays.
  - The first version counted any recorded passenger as on board and said "Unassign the 4 passengers". It now counts active assignments, the board's rule (van 1: 4 past, 0 on board).
- **Org admin:** Library shows "managed by Stawi for now" with no Upload. Activity shows "kept by Stawi for now" with a link to events.
- **Stawi admin:** Library and Activity are unchanged.
- No page errors. vitest 291 (+2 in `vehicleMessages.test.ts`); tsc clean; `next build` passes.

## Re-measurement (`baselines/2026-12-04-after-fixes/`), median of 5
- **J8 Readiness shown:** Studio 2.0 is 2.6 s vs 2.1 s (was 3.6 s vs 2.2 s).
- **Page load:** the layouts are level on Home, Event details, Speakers, Agenda and Participants. Studio 2.0 is still slower on Events (+0.4 s), Overview (+0.6 s; the server readiness report) and Attendees (+0.3 s). LCP is 0.4–1.0 s, and Home is now quicker than the current layout (0.8 vs 1.0 s).
- **Accessibility (serious/critical):** Studio 2.0 has 0 on every page except Agenda (2, the same in both layouts). The current layout still has some on Home, Event details and Agenda.
- **J1 Create an event:** unchanged (1.8 s, 2 clicks).

The first re-measurement attempt stopped on the clean-up tool's timestamp bug and left one ZZ event. It was removed, the tool is fixed, and the second run was clean (0 ZZ events afterwards).

## Walk-through (~6 min per layout), against 049c
- **Current layout:** one page captured mid-load.
- **Studio 2.0:**
  - the intended change only: Library and Activity for the org admin and event staff now show the new notes (the "empty" flag is gone);
  - the rest are mid-load captures and an existing console message on Files;
  - the Home "error" flag from the previous run didn't recur (that run had the leftover ZZ event).
