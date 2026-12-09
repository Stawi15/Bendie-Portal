# 064 Platform admin shortcuts

Developer request 2026-12-09: a platform admin's path to an organisation's settings (Studio 2.0 pilot, Copilot) is long: open the organisation switcher, scroll past every organisation to "Manage organisations", find the organisation, then scroll down its page. Developer chose the sidebar section; columns kept simple and clear.

## Requirements
- **FR-001** Platform admins see a "Platform" section in the sidebar (both layouts) with Organisations, Moderation and Games library. Nobody else sees it.
- **FR-002** The same three are in ⌘K (Go to, hint "Platform") for platform admins only, and found by what they hold (e.g. "copilot", "bingo").
- **FR-003** The organisation switcher keeps only organisations and "New organisation".
- **FR-004** The Organisations list shows "Studio 2.0" and "Copilot" as On (icon + word) or Off. If those settings can't be read (tables not yet created on that database), the columns are hidden; the rest of the list still works.
- **FR-005** On one organisation's page, the Studio 2.0 pilot and Copilot cards come first, in view without scrolling.
- **FR-006** "Organisations" stays marked as the current page on an organisation's page; the Games library has its breadcrumb label.

Out of scope: who can change what (unchanged), database changes, the event workspace sidebar.
