# Feature Specification: Setup mode (Phase 9b)

**Feature Branch**: `060-setup-mode`
**Created**: 2026-12-07
**Status**: Approved (developer: "proceed with phase 9" on the guided setup mode, 2026-12-07; "merge 9a and proceed with 9b")
**Input**: The Guided build (048a) as a guided journey from creating the event to the go-live check, without a separate workspace: the focused sidebar already exists (048a); add a step header on each page in the journey, Copilot suggestions per step (using 9a proposals), and a finish panel.

## Requirements
- **FR-001** While the Guided build is on, a page that belongs to a step shows a header: "Step N of M · Label", the step's status in words (Done / N to do / N blocking), up to two of its open readiness items (worst first), Back and Next step.
- **FR-002** Copilot suggestions per step (when the Copilot is on): proposal suggestions (event description, speaker bios, FAQs) fill the Copilot's box with a starter and leave room for the organiser's text; question suggestions (clashes, what's missing, is it ready). Nothing is sent for them.
- **FR-003** When every step is done and the event isn't blocked, the Overview shows "Every step is done" with a link to publish on Event details and "Turn off guided build". The Copilot never publishes.
- **FR-004** One Guided build state shared by the sidebar and the header (they can't disagree).
- **FR-005** The current layout and the Guided build off are unchanged.

## Success Criteria
- **SC-001** On the test Summit with the Guided build on: Speakers shows "Step 3 of 7 · Speakers" with its open item; Next goes to the next step's page; a suggestion fills the Copilot without sending.
- **SC-002** With the Guided build off, no header; no finish panel while steps remain; phone width without sideways scroll.
