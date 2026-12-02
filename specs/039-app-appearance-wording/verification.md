# Verification: 039 App appearance and Wording

Test environment only. The checks change the Summit event's headline, pills and speaker wording, then change them back through the pages. SQL confirmed afterwards that the values match the ones read before the run. The colours were not applied: the designer was only opened.

## Static (2026-12-02)
- tsc clean; lint clean on the changed files; vitest 226 (+4 appearance, +2 v2 journey).
- `next build` passes. It was built in a scratchpad worktree, never in the main folder.
- v1 Hero, Theme and Terminology were moved verbatim. Only the function name line differs.

## Browser (`evidence/checks.json`): 23/23
| Area | Checks |
|---|---|
| App appearance | heading; sidebar shows Event details / App appearance (current) / Wording and no Theme Colours; Previous/Next read Event details ← → Wording; preview shows the saved headline; an empty headline shows the event name; category and theme pills appear in the preview; Agenda screen; leaving asks first; saved → next: Wording; colours open today's designer; `/theme` shows App appearance, with the breadcrumb and sidebar saying so |
| Wording | heading; the sample follows the labels; a link must be full; saved → next: Speakers; Event details heading |
| Read-only | event staff: both pages show the note and disabled fields, with no Save |
| Phone, errors | 390 px with no sideways scrolling; no page errors |
| v1 | Hero, Theme and Terminology unchanged |

Three runs: the first and last were 23/23. The middle runs each had one slow-load timing failure (a 20 s wait that was too short; a v1 page that loads in about 3 s when tried alone). The wait was raised.

**Fixed during checks:** the headline was a tall text box; it is now a single line.

## Walk-through (production build, parallel, ~6.5 min), against 038
- **v1:** 252/252 visits, 0 differences.
- **v2:** 252/252 visits. One difference: Tester › Activities, which the 038 run captured mid-load and which this run captured loaded.

## Review fixes (2026-12-02, approved "fix 1 and 2 then merge")
| # | Finding | Fix |
|---|---|---|
| 1 | Readiness and Copilot links used the old names | Readiness titles and Copilot links use the Studio 2.0 names (Event details, App appearance, App colours, Wording). Readiness is shown only in Studio 2.0. Copilot's page search matches both the new and the old names. |
| 2 | The preview drew every app icon name as ⚡ | Common Ionicons names map to their closest icon (flash → bolt, rocket → rocket launch…); unknown names show a neutral icon; emoji are unchanged |
| 3 | Feedback link must start with https:// | Kept (not asked to change) |
| 4 | Colours save on Apply | No change (decision) |

Re-checked: tsc, lint, vitest 227 (+1 `previewIcon`), build in a worktree, browser 26/26 (new F1 readiness names via the API, F2 icon drawn, F3 nothing left to save). Test data confirmed unchanged by SQL.

**Not changed (shared with the current layout):** the organisation asset library's delete message still says "Hero & Branding fields".
