# Research: Event Readiness Engine (034)

## R1: Snapshot then rules

**Decision:** a loader builds a `ReadinessData` snapshot (event row, section counts, sessions, speakers, members, interest options, Planner counts or null). The rules are pure functions over that snapshot, and `evaluate` runs each one in a try/catch.

**Why:** rules can be unit tested without a database, the single-event and batched paths share the rules, and one failing rule can't break the report (FR-005).

**Detail:**
- Each part of the snapshot can be `null` ("Not available") when its query is refused or fails.
- A rule that needs a null part returns `not_available`.

## R2: Batched summary

**Decision:** `loadSummaryData(client, eventIds)` makes one `.in('event_id', ids)` query per table and groups the rows by event.

**Detail:**
- Large tables are counted from `event_id` only, or from the minimal columns the rule needs: session times, location, speaker ids; facilitator bio and avatar flags.
- The rules run per event, the same as for a single event, with `planner = null`. The Planner coverage rules then report `not_available` in lists, and lists show only the blocking and warning counts.
- Planner provisioning comes from the `events` row, so it is in both.

**Limit:** at most 200 events per request; larger lists are chunked by the hook.

## R3: Section content checks

**Decision:** move `SECTION_CHECKS`, `COUNTED_TABLES` and `GLOBAL_CAPABLE_TABLES` from the Dashboard into `readiness/sections.ts`, unchanged. The v1 Dashboard imports them, so it behaves the same.

**Detail:**
- The `content.<module>` rule is **recommended** when the section is in `ALWAYS_RECOMMENDED` (hero, agenda, emergency) or in the event's chosen modules. Otherwise it is **optional**.
- Only sections where `isSectionShownByModules` is true are included. This is today's split.

## R4: App users

**Decision:** `attendees.has_access` = at least one `event_members` row with a role the app uses: `attendee`, `speaker`, `facilitator`, `staff`, `host` or `organizer`. That is every role except `admin`, which is portal-only.

**Rationale:** fixes the attendee-only check (staff-only events). The access-code part is deferred (FR-007).

## R5: Members without email

**Decision:** read `event_members` with `user_id` and `profiles!event_members_user_id_fkey(email)`; count members whose email is empty.

**Detail:** if the join is refused, the result is `not_available`. Only the count is returned.

## R6: Overlaps

**Decision:** `findConflicts(sessions.map(toConflictInput), eventDates)` from `agenda.ts`. The count is the number of sessions with at least one location or speaker conflict, and the record ids are those sessions.

**Detail:** "outside dates" is reported as a separate count in the same rule's detail. The fix link is `agenda`.

## R7: Time zone

**Decision:**
- `event.basics` is blocking when the name, `starts_at`, `ends_at` or `timezone` is missing.
- `event.app_timezone` is a warning when `timezone` is set and isn't `Africa/Nairobi`.

## R8: Planner

**Decision:**
- `planner.provisioned` applies when `planner_provisioning_status` isn't `not_required`.
  - It is **done** when the status is `succeeded`.
  - It is **blocking** otherwise. A stale `pending` uses the existing `isPlannerProvisioningStale`, and its fix link is the Overview, where the existing banner offers Retry.
- The coverage rules read the counts from `computePlannerReadinessCounts`. A `null` count gives `not_available`.

## R9: Fix links

**Decision:** `fix.section` is an `EVENT_SECTIONS` key, so the page builds `/portal/events/{id}/{key}`. No invented routes.
