# Feature Specification: Ground transport board (Studio 2.0)

**Feature Branch**: `045-transport-board` | **Created**: 2026-12-02 | **Status**: Built

**Input**: The last piece of Logistics (roadmap Phase 5; doc 19 J5: "Ground transport: board view (movements → vehicles → passengers), drag with a keyboard alternative"). The developer said "continue" after 044d. No database or API changes. The current layout is unchanged.

## User story — see and rearrange transport at a glance (P1)
In Studio 2.0, Ground transport is a board:
- each **movement** is a card (name, route, date, pickup time, vehicle count; Add vehicle / Edit / Delete as today);
- its **vehicles are columns** with live occupancy ("3/12 seats", flagged **full** or **over**), route and status (Assign / Edit / Delete as today);
- **passengers are chips** (name, Boarded), with **Move…** (today's Move form, in the side panel) and **Unassign** (with confirmation);
- a manager can **drag** a chip onto another vehicle of the **same movement**. It uses the same move endpoint as the Move form, and the server enforces capacity and every other rule;
- **search** by movement, route or passenger (the matching chip is highlighted).

**Acceptance:**
1. Dragging moves the passenger, and the move persists.
2. Move… does the same without a mouse.
3. Unassign asks first.
4. A full vehicle shows "full".
5. The current layout keeps today's nested list.

## Requirements
- **FR-001:** Drops are allowed only onto another vehicle in the same movement (the Move form's scope).
- **FR-002:** Occupancy uses `vehicle.occupancy` (the live count), never a stored counter.
- **FR-003:** Drag is an enhancement; every action has a button (keyboard and screen readers).
- **FR-004:** Studio 2.0 tokens and badges.
