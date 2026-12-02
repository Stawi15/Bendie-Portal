# Verification: 040 Brand polish

Test environment only; no data was changed. The wrong-password attempt used a made-up address.

## Static (2026-12-02)
- tsc clean; lint 0 errors (the 2 warnings in the auth pages are old); vitest 227; `next build` passes (built in a scratchpad worktree).

## Browser (`evidence/checks.json`): 19/20 before the review fixes, 21/21 after (see below)
| Area | Checks |
|---|---|
| Sign-in pages | sign in, sign up, forgot and reset password at 1440 and 390 px: brand panel with the mark, card heading, no sideways scrolling, no page errors (10 checks) |
| Sign in | show/hide password labelled and working; "Forgot your password?" next to the field; autocomplete hints; tab icon is the 2026 mark |
| Header (v2) | the 2026 mark; no chip on organisation pages; a Bendie page shows the blue "Bendie" chip and bar; a Planner page shows the orange "Bendie Planner" chip and bar; no page errors |
| v1 | the current layout keeps its logo and has no product bar |
| **Fail L3** | A wrong password shows **no message**. Not caused by 040: the sign-in pages have no `<Toaster>` (it lives only in the portal), so every `toast.error` there is invisible. The same is true on `main` today (13 calls). Reported, not fixed (review #1). |

## Walk-through (production build, parallel, ~6 min), against 039
- **v1:** 252/252 visits; 1 difference (Tester › Planner logistics at 390 px, captured mid-load in 039).
- **v2:** 252/252 visits; 1 page differs (Summit › Event photos for org admin, captured while still loading).

## Review fixes (2026-12-02, approved "fix 1 and 2, keep the headline, then merge")
| # | Finding | Fix |
|---|---|---|
| 1 | Sign-in pages never showed their messages (live on main too) | `src/app/auth/layout.tsx` mounts the toaster for /auth with the portal's settings. Also prepared on a branch from main (`fix-auth-messages`) for the developer to push. |
| 2 | On phones the card sat mid-screen | The card is at the top on phones, centred from 1024 px |
| 3 | Panel headline | Kept as written |
| 4, 5 | Old blue bits on other auth pages; v1 header logo | Not changed (not asked) |

Re-checked: tsc, lint, build in a worktree; browser **21/21**: L3 now shows "That email and password don’t match…" and stays on sign in; new P2 puts the phone card heading within 200 px of the top.
