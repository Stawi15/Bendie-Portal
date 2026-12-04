# Studio 2.0 pilot: before/after (2026-12-04 12:20)

TEST (synthetic data), production build. Median of 5 runs, org admin, 1440×900. Current layout = v1, Studio 2.0 = v2.

## Journeys

| Journey | Current layout | Studio 2.0 | Change |
|---|---|---|---|
| J1 Create an event (to landing in it) | 1.76s | 1.84s | +5% |
| J1 clicks / typed fields / choices | 4 / 3 / 1 | 2 / 3 / 0 | — |
| J8 Readiness shown (from opening the Overview) | 2.15s | 3.59s | +67% |

## Pages

| Page | Load v1 → v2 (s) | LCP v1 → v2 (ms) | CLS v1 → v2 | axe serious+critical v1 → v2 |
|---|---|---|---|---|
| Home | 2.55 → 2.72 | 1024 → 1084 | 0.05 → 0.04 | 3 → 1 |
| Events | 1.99 → 2.69 | 1028 → 1272 | 0.0 → 0.08 | 0 → 0 |
| Event overview | 2.37 → 3.32 | 428 → 492 | 0.06 → 0.0 | 0 → 0 |
| Event details | 2.12 → 2.71 | 440 → 580 | 0.0 → 0.0 | 6 → 3 |
| Speakers | 2.11 → 2.74 | 420 → 520 | 0.02 → 0.0 | 0 → 0 |
| Agenda | 2.1 → 2.63 | 432 → 520 | 0.01 → 0.01 | 2 → 2 |
| Attendees | 3.35 → 4.73 | 448 → 680 | 0.01 → 0.01 | 41 → 44 |
| Participants (Planner) | 11.6 → 13.7 | 600 → 692 | 0.02 → 0.01 | 2 → 0 |

axe rules found (serious/critical):

- Current layout: color-contrast, label, select-name
- Studio 2.0: color-contrast, scrollable-region-focusable, select-name
