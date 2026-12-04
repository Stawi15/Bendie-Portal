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

## 049c Errors and speed (Sentry)

- **FR-C1** The app reports errors to Sentry from the browser and the server (including server request errors), plus page-load speed: LCP, INP and CLS via Sentry's browser tracing, sampled.
- **FR-C2** Each event is tagged `studio_layout` (`v1` / `v2`, kept current when someone switches) and `studio_org` (the organisation's ID), so pilot organisations can be compared across layouts.
- **FR-C3** **Privacy** (constitution; doc 32 spirit):
  - Sentry 11's `dataCollection` is set to collect nothing personal: user info, cookies, HTTP headers, bodies, URL query values, GraphQL, gen-AI and MCP content, database query values, queues, and stack-frame variables are all off;
  - no user identity, no IP address, no cookies or request headers or bodies;
  - email-like text is replaced in messages and breadcrumbs;
  - no session replay.
- **FR-C4** **Inert unless configured:** without `NEXT_PUBLIC_SENTRY_DSN` nothing is initialised or sent. `NEXT_PUBLIC_SENTRY_ENVIRONMENT` labels events (`test` / `production`).
- **FR-C5** The Sentry project `bendie-studio` (stawi-experiences, EU region) was created at the developer's request on 2026-12-04. The DSN is in `.env.test.local` with environment `test`; the developer adds it in production with environment `production`. Source-map upload needs an auth token and is deferred.

## 049d Session guide and pilot checklist

- **FR-D1** A guide for running 3–5 organiser sessions on the test environment (`specs/049-pilot/session-guide.md`). It covers:
  - set-up and the think-aloud script;
  - 8 timed tasks mapped to doc 38's measures: create, locate, unavailable feature explained, speaker on a session, readiness, guided build, export, palette;
  - a crossover order (half the organisers start in each layout);
  - the two 1–5 ratings;
  - clean-up of the test events they create.
- **FR-D2** A results sheet (`session-results.md`) with one row per organiser and task, the ratings, and a summary compared with `baselines/` and doc 38.
- **FR-D3** A **stage 2 checklist** (one friendly client in production), following doc 35:
  - production migration and Sentry settings;
  - a production smoke test;
  - stage 1 evidence (sessions, accessibility, Sentry);
  - open decisions settled;
  - the client's agreement;
  - a Stawi admin turns on the client's switch;
  - a week of daily Sentry watching, then a review call.

No code changes.
