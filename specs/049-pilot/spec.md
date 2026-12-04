# Feature 049: Pilot (roadmap Phase 10)

**Input:** "start the pilot" (developer, 2026-12-04), after Phase 6. Developer decisions (2026-12-04):
1. a **per-organisation switch**, off by default, which only platform admins change;
2. **test environment first** (Studio Test Org: before/after measurements and 3–5 organiser sessions), **then one friendly client** in production for at least a week (doc 35);
3. **errors and speed via Sentry**, tagged by layout.

Parts:
- **049a** per-organisation switch;
- **049b** before/after measurements;
- **049c** Sentry;
- **049d** session guide and pilot checklist.

## 049a Per-organisation switch

- **FR-A1** A new table `organization_studio2` (one row per organisation; no row = off). Members of the organisation can read it; only platform admins can change it; the database stamps who and when.
- **FR-A2** On an organisation's admin page, platform admins get a "Studio 2.0 pilot" on/off switch showing when it last changed, with loading and error-with-retry states.
- **FR-A3** "Try the new layout" (account menu) shows only to platform admins and to members of a pilot organisation. "Back to the current layout" always shows in Studio 2.0.
- **FR-A4** Members of a pilot organisation see a one-time invitation in the current layout ("Try Studio 2.0" / "Not now"; remembered per person and organisation).
- **FR-A5** Anyone else on Studio 2.0 is moved back to the current layout. This covers an earlier choice saved in the browser and a `?shell=v2` link, which now works only for people who are allowed. Nobody is moved on a failed read; a failed read isn't "no".
- **FR-A6** Nothing changes for platform admins, or for anyone on the current layout who isn't in a pilot organisation.
