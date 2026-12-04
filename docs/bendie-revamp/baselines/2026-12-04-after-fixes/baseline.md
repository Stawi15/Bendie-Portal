# Studio 2.0 pilot: before/after (2026-12-04 13:23)

TEST (synthetic data), production build. Median of 5 runs, org admin, 1440×900. Current layout = v1, Studio 2.0 = v2.

## Journeys

| Journey | Current layout | Studio 2.0 | Change |
|---|---|---|---|
| J1 Create an event (to landing in it) | 1.75s | 1.8s | +3% |
| J1 clicks / typed fields / choices | 4 / 3 / 1 | 2 / 3 / 0 | — |
| J8 Readiness shown (from opening the Overview) | 2.11s | 2.59s | +23% |

## Pages

| Page | Load v1 → v2 (s) | LCP v1 → v2 (ms) | CLS v1 → v2 | axe serious+critical v1 → v2 |
|---|---|---|---|---|
| Home | 2.51 → 2.39 | 1008 → 828 | 0.05 → 0.04 | 3 → 0 |
| Events | 1.99 → 2.36 | 1052 → 1028 | 0.0 → 0.08 | 0 → 0 |
| Event overview | 2.42 → 2.99 | 440 → 456 | 0.06 → 0.0 | 0 → 0 |
| Event details | 2.17 → 2.09 | 440 → 432 | 0.0 → 0.0 | 4 → 0 |
| Speakers | 2.13 → 2.13 | 428 → 436 | 0.02 → 0.0 | 0 → 0 |
| Agenda | 2.12 → 2.1 | 432 → 428 | 0.01 → 0.01 | 2 → 2 |
| Attendees | 3.27 → 3.52 | 420 → 424 | 0.01 → 0.01 | 0 → 0 |
| Participants (Planner) | 10.23 → 10.35 | 496 → 608 | 0.02 → 0.01 | 2 → 0 |

axe rules found (serious/critical):

- Current layout: color-contrast, label, select-name
- Studio 2.0: color-contrast
