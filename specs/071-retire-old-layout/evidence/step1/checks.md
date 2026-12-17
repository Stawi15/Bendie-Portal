# Step 1 checks (T016) — 2026-12-16

Run in the scratch worktree on the step 1 source (T003–T015).

- `tsc --noEmit`: passes (exit 0).
- `vitest run`: 54 files, 502/502 pass. Baseline was 56 files, 509 tests; the difference is exactly the two deleted test files (`shellLayout.test.ts` 5 tests, `studio2Rules.test.ts` 2 tests).
- ESLint on the changed files: clean.
- `next build`: passes; 54 `/portal` routes, all ƒ (dynamic), same as baseline (R1 `force-dynamic` holds). The build's lint warnings are the same warnings as before this change (no-explicit-any, exhaustive-deps, no-img-element in untouched files).

## T017 text search (SC-002)

`grep -rniE "Studio 2\.0|current layout|new layout|switch back|ready for you" src` outside comments and tests: no user-facing text. Remaining hits are comments only.
Also removed the ⌘K search keywords 'pilot' and 'studio 2.0' from the Organisations entry (src/lib/orgNav.ts), and the platform tour step title became "Turn it on or off" (one switch left).
