# Feature Specification: App appearance and Wording (Studio 2.0 Setup, part 2)

**Feature Branch**: `039-app-appearance-wording` | **Created**: 2026-12-02 | **Status**: Draft

**Input**: Setup part 2 (split by the developer on 2026-12-02 after 038). Doc 17 decisions: Hero + Theme become one **App appearance** page with a live phone preview; Terminology becomes **Wording**. Doc 19 journey: Event details → App appearance → Speakers → … The developer wants Studio 2.0 to feel like one journey. No database changes. The current layout is unchanged.

## User stories

### US1 See the app while you design it (P1)
On **App appearance**, the organiser edits what attendees see on the app's home screen and sees it change in a phone preview as they type:
- **Home screen:** headline (empty → the event name), description (empty → the event description), main image (empty → the card image, then Bendie's default), category pill (empty → "Event"), theme pill with an emoji or icon (empty → no pill).
- **Colours:** the three colours as swatches. "Customise colours" opens today's theme designer, which saves on Apply, as today.
- **Other images:** event card image, profile banner, gallery background, external gallery link.

The preview can show the Home or Agenda screen. Each field says what the app does when it's empty. There is one save bar for the text and images, an unsaved-changes guard, and today's asset picker. After saving: "Saved — next: Wording".

**Acceptance:**
1. Typing a headline changes the preview straight away; clearing it shows the event name.
2. A category and theme pill appear on the preview's hero, as in the app.
3. Applying colours in the designer updates the preview and the swatches.
4. People who can't edit the event see the page read-only (038 rule).

### US2 Wording (P1)
**Wording** sets what the app calls speakers (singular and plural), with a sample of how it reads, and the feedback form link, which explains the 18:00 last-day push. There is one save bar, an unsaved-changes guard, and read-only for people who can't edit. After saving: "Saved — next: Speakers".

### US3 One journey (P2)
In Studio 2.0 the Setup area reads **Event details → App appearance → Wording**:
- Theme Colours is part of App appearance, so it's not a separate entry, and its address opens App appearance at the colours.
- The sidebar, breadcrumbs and Previous/Next use these names and skip the merged step.

The current layout keeps Basics, Hero & Branding, Theme Colours and Terminology exactly as they are.

## Requirements
- **FR-001:** v2 only; v1 pages moved verbatim.
- **FR-002:** Fallback texts follow `context/updatedmobilefeatures.md` §1b.
- **FR-003:** Each page writes only its own columns, so the pages never overwrite each other:
  - App appearance: hero_title, hero_description, hero_image_url, image_url, profile_banner_image_url, gallery_background, gallery_external_url, category_label, theme_label, theme_icon.
  - Wording: facilitator_label_singular/plural, feedback_form_url.
  - Colours: today's designer.

  The category and theme pills move from Terminology to App appearance in v2, because they appear on the home hero.
- **FR-004:** The preview is today's `EventThemePreview`; new optional inputs leave its current output unchanged.
- **FR-005:** Studio 2.0 tokens, keyboard access, phone width (the preview goes below the form), and the copy standard.

## Success criteria
- **SC-001:** Every home-screen field changes the preview without saving.
- **SC-002:** The Setup area in Studio 2.0 has three steps in journey order.
- **SC-003:** The current layout is unchanged (walk-through).
