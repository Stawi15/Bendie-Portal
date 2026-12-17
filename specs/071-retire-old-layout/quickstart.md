# Quickstart: verifying 071

All builds and servers run in the scratch worktree (never the main folder), with `.env.test.local` loaded (`set -a; . ./.env.test.local; set +a`). TEST databases only.

## 1. Automated checks (after each step)

- `npx tsc --noEmit`
- `npx vitest run`: every test passes (the v1-only tests are removed in step 2, so the count drops)
- `npx eslint` on the changed files
- `npx next build`: passes, with `/portal/*` still rendered per request (shown as dynamic, ƒ, in the build output; research R1)

## 2. Text search (step 1)

Search `src/` for user-facing strings: "Studio 2.0", "current layout", "new layout", "switch back", "Try the new layout". Only comments may remain (spec SC-002).

## 3. Browser walk-through (after step 1, and again after step 2)

Start the test server on :3450 from the worktree, then run the walk-through as each of:

1. an organisation admin of an organisation whose Studio 2.0 switch is **off**;
2. a member;
3. a platform admin.

For each person:
- **Before signing in,** set the `studio_shell=v1` cookie. Also open one page with `?shell=v1`.
- **Every page shows the new layout:** sidebar plus canvas, no top tab bar. That covers organisation Home, People, Teams, Library, Activity, Settings, the Bin, the Events lists, every event-sidebar page (including the unconverted ones) and, for the platform admin, the platform pages.
- **The account menu** has no layout option.
- **Home** shows no pilot invitation.
- **Settings** has a "Copilot" section only.
- **The tour** starts as "Welcome to Bendie Studio" and has no "Switch back" step.
- **The platform Organisations list and org page** have no Studio 2.0 column or card, and the Copilot switch still turns on and off (switch it back to its original state).
- **No page errors** in the console.

Save screenshots and the walk-through report to `specs/071-retire-old-layout/evidence/`. Step 2's walk-through must match step 1's page for page (SC-004).

## 4. Docs

- The runbook lists 5 migrations, marked "(was 2)" to "(was 6)".
- The session guide describes single-layout sessions.
- architecture, tracker and ui-registry are updated.
