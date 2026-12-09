# Feature Specification: Save bar material and preview pill (063)

**Branch**: `063-save-bar-glass` | **Created**: 2026-12-09 | **Status**: Approved (developer, 2026-12-09: "proceed" after the architect investigation)

**Input**: Two UI issues from the developer's screenshots. (1) In the attendee-app preview on App appearance, the selected "Speakers (2)" tab's label isn't centred. (2) The setup pages' sticky "Save changes" bar floats as a white card over the content; the developer wants Apple's material: translucent over content that scrolls under it, more opaque towards the edge.

## Requirements
- **FR-001** The preview's selected tab is centred like the other tab.
- **FR-002** One `SaveBar` for the four Studio 2.0 setup pages (Event details, App appearance, Wording, Modules & visibility), keeping each page's content, wording and labels.
- **FR-003** The bar is attached to the scroll area's bottom edge (no floating card, nothing visible beneath it).
- **FR-004** While content is under it: blurred, translucent material, more solid towards the bottom, with a hairline on top. At the end of the form: blends into the page.
- **FR-005** Solid with "Reduce transparency" or without blur support; no transition with reduced motion.
