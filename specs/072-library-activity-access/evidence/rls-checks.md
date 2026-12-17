# Role checks on TEST (072)

## Test roles (T002, read-only lookup, 2026-12-17)

User IDs are redacted. Bendie Demo Org has no organisation members (only platform admins are event admins there), so the checks use **Studio Test Org** ("STO").

| Role | Who on TEST | Notes |
|---|---|---|
| Platform admin | the test platform admin | global role admin; event admin on STO "tester" and all Demo Org events, not an org member |
| Org admin | STO owner | org role owner; event admin on "Studio Test Summit 2027" and "tester" |
| Org staff | STO member | org role member; event role staff on "Studio Test Summit 2027" |
| Event organiser, not an org member | "Studio Test Organiser" (created for 072 with the developer's approval, 2026-12-17) | event role organizer on "Studio Test Summit 2027"; no organisation membership; global role attendee; login in `.env.test.local` (`STUDIO_TEST_ORGANISER_*`) |
| Org attendee | one of STO's 30 org attendees | org role attendee |
| Other organisation | STO owner, checked against Bendie Demo Org's rows | has no role in Demo Org |

## How the checks ran

Each check ran in one `DO` block on TEST, with nothing kept:
- **Seed rows:** as the database owner, the block adds one Library image and file for Studio Test Org (STO) and one for Bendie Demo Org, plus one STO team with the staff member in it.
- **Per role:** it switches to `authenticated` with that person's ID, runs every check, then undoes it.
- **At the end:** the whole block undoes itself by raising its result as an error.

Afterwards TEST was confirmed unchanged: 0 assets, 0 teams, 24 Activity rows, 0 org-assets files, Summit not in the bin.

## Results (T009, T012, T014, T020, T022): 2026-12-17

| Check | Platform admin | Org admin | Org staff | Event organiser | Org attendee | Expected |
|---|---|---|---|---|---|---|
| Library list, own org (STO) | 1 | 1 | 1 | 1 | **0** | ✓ |
| Library list, other org (Demo) | 1 | **0** | **0** | **0** | **0** | ✓ |
| Library files list, own org | 1 | 1 | 1 | 1 | **0** | ✓ |
| Upload record, own org | ok | ok | ok | ok | **refused** | ✓ |
| Upload record as someone else | ok | (self) | **refused** | **refused** | **refused** | ✓ |
| Upload record pointing at another org's file | ok | **refused** | **refused** | **refused** | **refused** | ✓ |
| Upload record into other org | ok | **refused** | **refused** | **refused** | **refused** | ✓ |
| Upload file, own org folder | ok | ok | ok | ok | **refused** | ✓ |
| Upload file, other org folder | ok | **refused** | **refused** | **refused** | **refused** | ✓ |
| Delete Library record (rows) | 1 | 1 | **0** | **0** | **0** | ✓ |
| Activity read, own org (rows) | 24 | 24 | **0** | **0** | **0** | ✓ |
| Activity read, other org | 4 | **0** | **0** | **0** | **0** | ✓ |
| Add Activity entry directly | ok | **refused** | **refused** | **refused** | **refused** | ✓ |
| Teams read | 1 | 1 | 1 | **0** | **0** | ✓ |
| Team members read | 1 | 1 | 1 | **0** | **0** | ✓ |

| Signed out (anon) | Result | Expected |
|---|---|---|
| List any org-assets file | **0** (was: every file, via `org_assets_public_read`) | ✓ |
| List any Library record | **0** | ✓ |

| Other checks | Result | Expected |
|---|---|---|
| Org admin uploads → automatic Activity entry with them as the actor | true | ✓ (FR-006, SC-004 at database level) |
| Org admin renames a team | 1 row | ✓ (writes unchanged, FR-010) |
| Platform admin adds a product-history entry directly (the `logProductHistory` path) | ok | ✓ (FR-006, FR-011) |
| Organiser's only event moved to the bin → Library list / upload / `can_use_org_library` | 0 / refused / false | ✓ (analyze U1) |

**File delete (storage):** the database refuses direct `DELETE` on `storage.objects` from SQL ("Use the Storage API instead"), for every role. The file-delete rule is therefore checked through the app in T013, where the org admin deletes through the Storage API.

**Event organisers and Teams:** the organiser isn't an organisation member, so 0 Teams is expected; Teams are for organisation staff (FR-010).

## Rerun after narrowing the Library (2026-12-17, T036)

The developer re-applied the migration to TEST (twice). Post-check: 10 new / 0 old / 2 helpers; `can_use_org_library`
now uses `is_organization_admin` (not `is_organization_staff`). One rolled-back role check, with a seeded image, file
and team (TEST verified unchanged afterwards: 0 assets, 0 files, 0 teams, 0 team members).

| | Library list / files | Upload record / file | Into other org | Delete record | Activity read | Teams / members read |
|---|---|---|---|---|---|---|
| Org admin (owner) | 1 / 1 | ok / ok | refused | 1 | 46 | 1 / 1 |
| Member, event role staff (no organiser role) | **0 / 0** | **refused / refused** | refused | 0 | 0 | **1 / 1** |
| Event organiser (no org membership) | 2 / 2 | ok / ok | refused | 0 | 0 | 0 / 0 |
| Org attendee | 0 / 0 | refused / refused | refused | 0 | 0 | 0 / 0 |

(The organiser sees 2 because the org admin's test upload earlier in the same transaction was still there.)
