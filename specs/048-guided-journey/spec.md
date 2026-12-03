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
