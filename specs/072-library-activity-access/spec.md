# Feature Specification: Library, Activity and Teams access

**Feature Branch**: `072-library-activity-access`

**Created**: 2026-12-17

**Status**: Draft

**Input**: User description: "Library, Activity and Teams access (architect blueprint confirmed by the developer 2026-12-17). Today only platform admins can use the organisation Library, read the organisation Activity history, and anyone signed in can add Activity entries; Teams can be read by any organisation member including attendees. Library: organisation staff and event organisers of the organisation's events can see, pick and upload; only org admins and platform admins delete; attendees cannot list it. Activity: org admins and platform admins only; no direct entries except the platform admin product switch; hidden from non-admins. Teams: reading limited to staff. One rerunnable change, TEST first, production as runbook migration 6 after a read-only check. Out of scope: per-event libraries, event Activity logs, Planner, redesigning Library/Activity pages."

## Background

Bendie Studio is being piloted with clients, who are added as **org admins** and land in their own organisation. Three organisation-level areas were built when only Stawi's platform admins used the portal, and their access rules were never widened:

- **Library**: the organisation's shared images. It is the Library page and also the image picker on Activities, Excursions, Expo, News, Event photos and App appearance. Today only platform admins can list, upload to or delete from it. Everyone else sees an empty Library, and every image picker fails for them.
- **Activity**: the organisation's change history (Library changes, Teams changes, product switches). Today only platform admins can read it. Anyone signed in, including an attendee of any event, can add entries to any organisation's history directly, so the history can be faked.
- **Teams**: groups of people used to assign staff to events faster. Org admins can already manage Teams. Reading Teams is allowed to any organisation member, and on TEST 30 of the 32 organisation members are attendees.

### Terms

- **Platform admin**: Stawi staff with platform-wide access.
- **Org admin**: an organisation member with role owner or admin.
- **Organisation staff**: an organisation member with role owner, admin or member. Attendees are not staff.
- **Event organiser**: someone with role host, organizer or admin on an event. They may not be an organisation member.
- **Attendee**: someone who uses the attendee app. They can be an organisation member with role attendee, or an event member with role attendee or speaker.

## Clarifications

### Session 2026-12-17 (after `/review`)

- Q: Should plain organisation members (role `member`) use the Library? → A: No. In production 287 of 307 `member` rows are people who only attend events (evidence/production-org-roles.md). The Library is for org admins and event organisers (plus platform admins). Teams reads stay with organisation staff (owner/admin/member).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Organisers can use the Library and image pickers (Priority: P1)

A client org admin, or an event organiser for one of the organisation's events opens the Library and sees the organisation's images. They upload new images there, and when editing an event page (for example News or Event photos) they can pick an existing image or upload a new one.

**Why this priority**: Without it, no client can add an image anywhere in Studio. Every image picker fails for anyone who isn't a platform admin, which blocks the pilot.

**Independent Test**: Sign in as the org admin and an event organiser in the same organisation. Each opens the Library and an event page's image picker, sees the same images, and can upload one.

**Acceptance Scenarios**:

1. **Given** an organisation with images in its Library, **When** an org admin or an event organiser of one of its events opens the Library, **Then** they see all of that organisation's images.
2. **Given** an event organiser of an event in that organisation who isn't an organisation member, **When** they open an image picker on that event, **Then** they see the organisation's images and can choose one.
3. **Given** an org admin or an event organiser, **When** they upload an image (on the Library page or in a picker), **Then** it is saved to that organisation's Library and appears in the list.
4. **Given** someone with Library access to organisation A only, **When** they try to see or add to organisation B's Library, **Then** they see nothing and the upload is refused.

---

### User Story 2 - Only org admins delete Library images (Priority: P1)

Org admins and platform admins can remove images from the Library. Event organisers can't, and they don't see a Delete action.

**Why this priority**: Images are shared across the organisation's events. If any event organiser could delete them, one event could break another event's pages.

**Independent Test**: As an org admin, delete an image; it disappears. As an event organiser, no Delete action is shown, and a delete attempted directly is refused.

**Acceptance Scenarios**:

1. **Given** an org admin on the Library page, **When** they delete an image, **Then** the image and its file are removed and the deletion shows in Activity.
2. **Given** an event organiser who isn't an org admin, **When** they view the Library, **Then** no Delete action is shown.
3. **Given** a non-admin, **When** they attempt to delete an image or its file by any route, **Then** the deletion is refused and the image stays.

---

### User Story 3 - Org admins see their organisation's Activity (Priority: P2)

A client org admin opens Activity and sees who changed what in their organisation: Library uploads and deletions, Teams changes and product switches. The header's recent-activity list shows the same history.

**Why this priority**: Org admins are the clients' accountable owners and need this oversight. It isn't needed for creating events, which is why it is P2.

**Independent Test**: As an org admin, upload an image, then open Activity. The upload is listed with your name.

**Acceptance Scenarios**:

1. **Given** an org admin, **When** they open Activity, **Then** they see their organisation's history, newest first, as platform admins already do.
2. **Given** an org admin of organisation A, **When** they look at Activity, **Then** none of organisation B's history appears.
3. **Given** an org admin, **When** they open the header's recent-activity list, **Then** it shows their organisation's latest entries and a "View all activity" link.

---

### User Story 4 - Activity is hidden from everyone else, and can't be faked (Priority: P2)

Staff who aren't org admins, event organisers and attendees don't see Activity anywhere. No one except the platform-admin product switch and the automatic change logging can add entries.

**Why this priority**: It closes a security gap (fake history) and prevents a page that looks broken (an empty Activity list for non-admins).

**Independent Test**: As a staff member, check the sidebar, ⌘K and the header: there is no Activity, and opening its address shows the admin-only note. Then try to add an Activity entry directly as an ordinary signed-in user: it is refused.

**Acceptance Scenarios**:

1. **Given** organisation staff who aren't org admins, or an event organiser, **When** they look at the sidebar, ⌘K and the header, **Then** Activity, "View all activity" and the recent-activity list are not shown.
2. **Given** such a person, **When** they open the Activity address directly, **Then** they see "Only organisation admins can see this" instead of an empty list.
3. **Given** any signed-in user who isn't a platform admin, **When** they try to add an entry to an organisation's history directly, **Then** it is refused.
4. **Given** an org admin uploads or deletes an image or changes a team, **When** the change is saved, **Then** an Activity entry is still recorded automatically with their name.
5. **Given** a platform admin switches a product, **When** it is saved, **Then** the product-change entry is still recorded.

---

### User Story 5 - Attendees can't read Teams or the Library list (Priority: P3)

People who only attend events (attendee app users) can't list an organisation's Teams, team members or Library.

**Why this priority**: It is a data-exposure fix with no visible change for portal users. Attendees don't use these areas.

**Independent Test**: As an attendee account, try to read the organisation's teams, team members and Library list directly: each returns nothing. Org admins and staff still see Teams as before.

**Acceptance Scenarios**:

1. **Given** an organisation member with role attendee, **When** they try to read that organisation's teams or team members, **Then** nothing is returned.
2. **Given** organisation staff, **When** they open Teams, **Then** they see the teams and members as today, and org admins can still create, edit and delete teams and members.
3. **Given** an attendee, **When** they try to list the organisation's Library, **Then** nothing is returned, but images used in the attendee app still load by their links.

---

### Edge Cases

- **Several organisations**: a person is an org admin in organisation A and an event organiser in organisation B. They can use both Libraries and see only A's or B's images in each. They see Activity only where they are an org admin.
- **Losing access**: an event organiser is removed from their only event in the organisation, or that event is moved to the bin. They lose Library access straight away. If the event is restored from the bin, access comes back. Images they uploaded stay.
- **Pages open when access changes**: a person opens a page and then their role changes. Whatever they try next is decided by their current role.
- **Platform admins**: keep full access to all three areas in every organisation, exactly as today.
- **Organisation switch**: switching organisation shows the new organisation's Library, Activity visibility and Teams, decided by the person's role there.
- **Role still loading**: while the person's organisation role is being checked, Activity entry points and the Library Delete action stay hidden rather than flashing.
- **Upload into another organisation's folder**: an image file can be uploaded only into the folder of an organisation the person has Library access to.
- **Rerun**: applying the change twice gives the same result as applying it once.
- **Production differs from TEST**: if the read-only check shows production's current rules differ from TEST, the rollout stops and the developer decides before anything is applied.
- **Plain members**: an organisation member (role member) who organises none of its events can't use the Library: Library isn't in their sidebar or ⌘K; opening the page directly says "Only organisation admins and event organisers can use the Library" and offers no Upload. They still read Teams.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Org admins, and event organisers of any event in an organisation that isn't in the bin, MUST be able to see that organisation's Library (the Library page and every image picker), in addition to platform admins.
- **FR-002**: The same people MUST be able to upload images to that organisation's Library, both the Library record and the image file, and only into that organisation's Library.
- **FR-003**: Only org admins of the organisation and platform admins MUST be able to delete Library images (record and file).
- **FR-004**: Attendees and people with no role in the organisation MUST NOT be able to list an organisation's Library. Images MUST stay viewable by their links, so the attendee app keeps working.
- **FR-005**: Only org admins of the organisation and platform admins MUST be able to read the organisation's Activity history (the Activity page and the header's recent-activity list).
- **FR-006**: No one except platform admins MUST be able to add Activity entries directly. The automatic logging of Library, Teams and product changes MUST keep recording entries, with the person who made the change.
- **FR-007**: The Activity link in the sidebar, the Activity item in ⌘K, and the header's recent-activity list with its "View all activity" link MUST be shown only to org admins of the current organisation and platform admins.
- **FR-008**: Someone else who opens the Activity page directly MUST see the message "Only organisation admins can see this" instead of an empty list.
- **FR-009**: The Library's Delete action MUST be shown only to people who can delete (FR-003).
- **FR-010**: Reading an organisation's teams and team members MUST be limited to organisation staff and platform admins. Who can create, edit and delete teams and members MUST stay unchanged (org admins and platform admins).
- **FR-011**: Everything platform admins can do today in these three areas MUST keep working unchanged.
- **FR-012**: The change MUST be safe to apply more than once, and MUST be applied to TEST first and checked there with an org admin, a member who organises no event, an event organiser and an attendee.
- **FR-013**: Before production, the developer MUST run a read-only check that lists production's current rules for these areas and confirms they match TEST. The production rollout runbook MUST include the change as migration 6, applied before the matching app code is deployed.
- **FR-014**: The project's records of these access rules (schema notes, architecture notes, runbook) MUST be updated, replacing the old "writable only by platform admins, confirm with your team" note.
- **FR-015**: An organisation member who isn't an org admin and organises none of the organisation's events MUST NOT be able to list or upload to its Library, the Library MUST NOT appear for them in the sidebar or ⌘K, and if they open the Library page directly it MUST tell them who can use it instead of offering Upload.

### Key Entities

- **Library image**: an organisation's shared image. It belongs to one organisation, has a file in the organisation's folder and a public link, and records who uploaded it.
- **Activity entry**: one change in an organisation's history: which area, what action, which record, what changed, who did it and when.
- **Team / team member**: a named group of an organisation's people, used to assign staff to events.
- **Organisation membership**: a person's role in an organisation (owner, admin, member or attendee).
- **Event membership**: a person's role on an event (host, organizer, admin, staff, speaker or attendee).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An org admin and an event organiser can each upload an image and pick it on an event page, with 0 errors, in the TEST check.
- **SC-002**: Image pickers succeed on all 6 event-page types that use them (Activities, Excursions, Expo, News, Event photos, App appearance) for an event organiser who isn't a platform admin.
- **SC-003**: Every attempt to break the rules is refused or returns nothing, 100% of the time in the TEST check:
  - an attendee, or someone with no role, listing the Library, Teams or Activity;
  - a non-admin deleting a Library image;
  - anyone who isn't a platform admin adding an Activity entry directly;
  - anyone reaching another organisation's Library, Activity or Teams.
- **SC-004**: An org admin's Library upload appears in their Activity history with their name.
- **SC-005**: Non-admins see 0 Activity entry points: sidebar, ⌘K, header list and "View all activity".
- **SC-006**: Every platform-admin action that worked before still works: the walk-through shows no new errors or changes for the platform admin.
- **SC-007**: Applying the change a second time on TEST produces no error and no difference.

## Assumptions

- Production currently has the same rules for these areas as TEST. The project's schema notes say they were copied from production, but this is confirmed by the developer's read-only check before rollout (FR-013), not assumed.
- Only the portal reads Teams. Project docs describe Teams as portal-managed groups for event assignment, so the attendee app doesn't need them.
- The image files stay publicly viewable by link, as they are today. Only listing and changing them is restricted.
- Event organisers who aren't organisation members (for example, an agency) may see that organisation's shared images. The developer accepted this to avoid splitting the Library per event.
- Hiding Activity and Delete in the app is a convenience. The access rules are what enforce FR-001–FR-006 and FR-010.
- The developer applies database changes to TEST and production; the assistant does not.
- Out of scope:
  - per-event libraries;
  - each event's own Activity log;
  - the Planner;
  - redesigning the Library or Activity pages;
  - the Event photos attendee-upload flow (separate image store).
