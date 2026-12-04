# Feature 048: Guided journey (roadmap Phase 6)

**Input:** Roadmap Phase 6: the guided-build rail (doc 19 "Two modes, one dataset"), the 3-field create sheet, CSV/XLSX export, and the ⌘K palette. The developer asked for "one journey from start to finish" (roadmap, 2026-12-02) and said "continue" after 047. Split like 047:
- **048a** Guided build in the event sidebar;
- **048b** create sheet;
- **048c** export;
- **048d** palette.

## 048a Guided build

**Developer decision (2026-12-03):** the checklist lives in the event sidebar, not as a third column.

### User story
An organiser setting up an event turns on Guided build. The sidebar shows the setup steps in journey order, with progress, what's done, and where they are. Each step opens the real page. Turning it off brings back the normal menu, and nothing is lost.

### Requirements
- **FR-A1** In Studio 2.0, the event sidebar has a "Guided build" switch. When on, the sidebar shows the steps instead of the area menu, with progress ("3 of 7 done") and an "All pages" control that turns guided build off.
- **FR-A2** **Steps come from the event's readiness report (034).**
  - Journey order: Event details → App appearance → Speakers → Agenda → Run of show (Planner) → Attendees & access → Logistics (Planner) → Content → Go-live check.
  - A step shows only when the event has blocking, warning or recommended checks for it.
  - A step is done when all of those checks pass.
  - Go-live check is done when the event has no blocking issues.
  - Optional and informational checks, and checks this person can't read, don't count.
- **FR-A3** Each step links to the page holding its first open item, or to the step's main page when nothing is open. The step for the page you're on is marked as current. It never blocks navigation.
- **FR-A4** The checklist refreshes when you move to another page, so a save shows up on the next step.
- **FR-A5** **Default:**
  - on for the event's creator while the event has blocking issues; otherwise off;
  - an explicit choice is remembered per person and event in this browser.
- **FR-A6** Loading, error-with-retry, and no-steps states. In the collapsed sidebar the steps show as icons with their names as labels.
- **FR-A7** The current layout and the Overview's readiness panel behave as before.

### Out of scope (048a)
- Storing the choice across devices (would need a database change).
- Reordering or hiding steps.
- Planner-only events beyond the checks readiness already has.

## 048b Create sheet

### Requirements
- **FR-B1** In Studio 2.0, "+ New event" (every entry point) opens one side sheet, not the 4-step dialog. It has three things:
  - the name;
  - when: start, end and time zone;
  - the products, shown only when the organisation has both (otherwise the one product is named).
- **FR-B2** "More options (optional)", collapsed: location, and "Choose modules now". Without it the event gets every module (today's "Skip for now"), so readiness adapts later.
- **FR-B3** Same rules as today:
  - field validation, plus an inline message when no product is chosen;
  - the draft on this device (Continue / Discard; Save & exit);
  - the entitlement check, duplicate-submit protection, and the honest messages after creating;
  - the read-back.
- **FR-B4** After creating, it lands on the event's Overview with Guided build on (doc 19 J1 step 3).
- **FR-B5** Escape and Cancel close it and keep the draft. Focus stays inside the sheet. It works at phone width.
- **FR-B6** The current layout keeps today's dialog.
- **Already in place:** Planner setup's Retry, including a stale "pending" (B4), on the Overview (PlannerProvisioningBanner).
- **Fixed with this:** the create flow was mounted outside ShellProvider, so it always saw the current layout. The Studio 2.0 wording from 038 now shows.
- **Out of scope:** "Start from a previous event" (needs approval, doc 40 Q9) and "from a brief" (AI ingestion).

## 048c Export

### Requirements
- **FR-C1** In Studio 2.0, Speakers, Agenda, Attendees and Travel have an **Export** button with **Excel (.xlsx)** and **CSV (.csv)** (doc 19).
- **FR-C2** It exports the whole list as the person can read it. It's built in the browser from the same reads the page uses (RLS applies); nothing new is exposed server-side and nothing is uploaded.
- **FR-C3** **Contacts follow Bendie's rule:** Attendees get Email and Phone columns only when the app returned contacts to this person (`get_event_member_contacts`), and Travel has names only.
- **FR-C4** **Safe files:**
  - cells that start with = + - @ (or a tab / carriage return) get a leading apostrophe, so they can't run as formulas; plain numbers are kept;
  - file names follow "event-list-YYYY-MM-DD";
  - Excel has a bold, frozen header row.
- **FR-C5** **What's in each file:**
  - **Agenda:** times in browser local time, as the page shows them; sessions in start order; speakers in their order; breakout mode only for sessions with rooms.
  - **Attendees:** name, contacts when allowed, job title, role, onboarding, player number, date added.
  - **Speakers:** profile fields and app-profile status.
  - **Travel:** every attendee's entries.
- **FR-C6** Exporting shows "Exporting…", then a toast with the row count, or an error toast if it fails. Agenda's Export is available to people who can't edit. The current layout is unchanged.

## 048d Command palette

### Requirements
- **FR-D1** In Studio 2.0, ⌘K / Ctrl K, or the header's "Search or jump to…" button (which replaces "Search experiences…"), opens a palette. It's deterministic, with no model (doc 18).
- **FR-D2** **Groups, in order:**
  - **Recent:** the last 8 pages and records, per person, on this device; shown before you type.
  - **Go to:** organisation pages, plus this event's pages exactly as the Studio 2.0 sidebar lists them (names, merges, Planner pages).
  - **Actions:** Add speaker and Add session (opening the real page's new record), and New event when allowed.
  - **Events:** the organisation's events.
  - **Records:** this event's speakers, sessions and attendees whose name or title matches, read as the signed-in person.
  - **Help:** Keyboard shortcuts.
- **FR-D3** When nothing available matches, a page this event doesn't have is explained ("Bendie Planner isn’t enabled for this event"). It can't be selected (doc 18; doc 10 #5).
- **FR-D4** **Keyboard:** ↑/↓ move (combobox + listbox, `aria-activedescendant`), Enter opens, Esc closes and focus returns. Every navigation goes through the unsaved-changes guard.
- **FR-D5** Loading ("Searching this event…") and error states for the record search. It works at phone width. The current layout keeps today's event search.
- **Out of scope:** the G-then-letter and N/J/K shortcuts (doc 18 lists them as optional); "Ask Copilot…" (comes with Phase 7); a new dependency (no `cmdk`; built with the app's parts).
