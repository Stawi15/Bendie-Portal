# Feature Specification: Brand polish (new mark, sign-in, product switching)

**Feature Branch**: `040-brand-polish` | **Created**: 2026-12-02 | **Status**: Draft

**Input**: The developer's polish notes of 2026-12-02 (memory: polish and brand notes):
- the sign-in page should look polished and use the new logo (`public/brand/bendie-mark-2026.png`, a navy and orange "b");
- add the new logo to Studio 2.0;
- make switching between Bendie and Bendie Planner feel distinct through colour, as the old app did or in a combined look.

Doc 20: the product accent is a marker only, never on actions. No database changes.

## User stories
### US1 A sign-in that looks like Bendie (P1)
Sign in, create account, forgot password and reset password share one look:
- a navy brand panel taken from the mark, with the logo, a short line about Studio, and the two products (Bendie: the attendee app; Bendie Planner: travel, logistics and operations);
- the form card in Studio tokens;
- on phones, the panel becomes a slim header.

Sign-in itself also gets:
- "Forgot your password?" next to the password field;
- a labelled show/hide password button;
- autocomplete hints.

The sign-in logic and messages are unchanged.

### US2 The new mark everywhere it's shown first (P1)
The browser tab icon and the Studio 2.0 header use the 2026 mark. The current layout's header keeps its logo.

### US3 Know which product you're in (P1)
The Studio 2.0 header shows which product you're working in, next to the logo:
- a chip, "Bendie" (blue) or "Bendie Planner" (orange), with a dot and the word, never colour alone;
- a thin bar under the header in the same colour.

Moving from a Bendie page to a Planner page changes both, with a short colour transition (none with reduced motion). Organisation pages with no product show neither.

## Requirements
- **FR-001:** Brand colours are sampled from the mark (navy #00195a, orange #f77000) and used for brand surfaces only: the sign-in panel and its accents. Product colours stay the 029 `product-*` tokens.
- **FR-002:** The product shown is the header's existing route-based product (`breadcrumbProduct`); no new state or requests.
- **FR-003:** The sign-in pages sit outside the layout setting (it applies under /portal only), so their new look and the tab icon apply to everyone once released. This is the developer's request.
- **FR-004:** Keyboard access and contrast; the decorative glows and bar are hidden from assistive technology.

## Success criteria
- **SC-001:** All four sign-in pages show the same brand panel and card, at desktop and phone width.
- **SC-002:** On an event with both products, opening a Planner page turns the chip and bar orange, and a Bendie page turns them blue.
- **SC-003:** The current layout's event pages are unchanged (walk-through), apart from the tab icon.
