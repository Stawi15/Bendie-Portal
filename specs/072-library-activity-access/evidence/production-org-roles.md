# Production organisation roles (read-only, 2026-12-17)

Bendie production (`droaamagpsojkzznywgd`), two read-only `select` counts after `/review` issue 2. Aggregates only.

| Org role | Rows | Organisations |
|---|---|---|
| owner | 2 | 2 |
| admin | 6 | 3 |
| member | 307 | 9 |
| attendee | 86 | 2 |
| staff / facilitator | 0 | 0 |

So no one loses access through the `staff`/`facilitator` roles (review issue 2 doesn't arise in production today).

What the 307 `member` rows do in their organisation's events:

| | Count |
|---|---|
| host/organizer/admin of at least one event | 11 |
| in events, but only in other roles (attendee etc.) | 287 |
| in no event | 6 |
| (not counted: memberships whose events all belong to other orgs) | 3 |

Most `member` rows in production are people who only attend events. With 072's definition (organisation staff = owner/admin/member)
they would all get Library list and upload, and they can already open Studio. They can't delete, and they can't see Activity.
Decision needed before migration 6 (see the 072 review follow-up).
