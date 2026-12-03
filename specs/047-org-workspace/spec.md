# Feature Specification: Organisation workspace (Studio 2.0)

**Feature Branch**: `047-org-workspace` | **Created**: 2026-12-03 | **Status**: In progress (047a)

**Input**: Roadmap Phase 5, the last area: Organisation workspace (doc 17: Home, Events, People + Teams, Library, Activity). The developer said "continue" after 046. Split like 044:
- **047a** one Home;
- **047b** People with Teams as a tab;
- **047c** Library and Activity.

No database or API changes. The current layout is unchanged.

## 047a User story — one Home (P1)
In Studio 2.0, Home is **one page for the organisation**, not one per product (today `/portal` redirects to a Bendie or Planner home):
- **Needs attention:** active and upcoming events whose readiness (feature 034) has blocking issues or warnings, most blocking first, with the counts and a link to the event's Overview.
- **Coming up:** the next events by start date, with readiness and products.
- **Product filter** (All / Bendie / Bendie Planner) when the organisation has both.
- Recent activity, people preview and quick actions (New event, Add person), as today.

**Acceptance:**
1. `/portal` shows Home in Studio 2.0 (no redirect).
2. An event with blocking readiness issues is listed under Needs attention with its counts.
3. The product filter narrows both lists.
4. The current layout keeps today's redirect and product homes.

## Requirements
- **FR-001:** Readiness comes from `/api/readiness/summary` (one request for all events); nothing is recomputed in the browser.
- **FR-002:** Recent activity uses the same query as today's home, lifted into a shared hook.
- **FR-003:** Products per event come from `event_products` (one query).
- **FR-004:** Studio 2.0 tokens; loading, empty and error states; phone width.
