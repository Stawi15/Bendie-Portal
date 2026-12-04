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

## 049b Before/after measurements

- **FR-B1** A repeatable tool, `docs/bendie-revamp/tools/baseline.py`, measures both layouts on a production build against the test project, as the Summit's org admin (median of 5 runs):
  - **J1 Create an event:** seconds to landing in the new event, plus clicks, typed fields and choices. Each run's real Bendie-only "ZZ" event is removed with the test clean-up tool.
  - **J8 Readiness review:** seconds from opening the Overview to readiness being shown.
  - **Page speed** on 8 pages: load, LCP and CLS.
  - **Accessibility:** axe-core serious and critical findings per page.
- **FR-B2** It writes `baseline.json` and a readable `baseline.md`. The first results go to `docs/bendie-revamp/baselines/2026-12-04/`.
- **FR-B3** Deferred to the organiser sessions (049d), because they need people:
  - time to find a feature for a first-time user;
  - the "I knew what to do next" / "I found what I needed" ratings;
  - import and agenda-building times.
- Times on one laptop compare the two layouts with each other; they aren't absolute targets.
