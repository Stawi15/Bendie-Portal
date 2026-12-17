# Step 2 checks (T029, T030) — 2026-12-16

Run in the scratch worktree on the step 2 source (T019–T028).

- `tsc --noEmit`: passes (exit 0).
- `vitest run`: 54 files, 502/502 pass. Same as step 1: none of the deleted components had tests.
- ESLint on the changed files: 0 errors. 3 warnings, all already there before 071 (exhaustive-deps in attendee-travel and members).
- `next build`: passes; 54 `/portal` routes, all ƒ (dynamic). First-load JS, step 1 → step 2:
  - `/portal` 324 → 322 kB
  - `/portal/bendie` 331 → 323 kB
  - event dashboard 289 → 284 kB (page code 11.1 → 6.55 kB)
  - event agenda 358 → 354 kB
  - `/portal/people` 329 → 329 kB

## T029 (SC-003)

`grep -rn "shell ===\|useShell().shell\|PageV1\|EventWorkspaceV1\|DashboardV1\|studio_shell" src`, outside comments: nothing.
Two comment mentions remain as design history (OverviewV2 "today's Dashboard (DashboardV1)", useEventWorkspace).
`ShellContext` holds the nav drawer state only. No file in `src/components`, `src/lib` or `src/contexts` lost its last importer without being deleted (checked against HEAD).
