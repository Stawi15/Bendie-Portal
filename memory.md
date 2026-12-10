# Memory: Bendie Studio 2.0 redesign (063–066 merged, tester environment live)

Last updated: 2026-12-10

## What was built

- 063 Save bar (shared `src/components/form/SaveBar.tsx`, glass only while content scrolls under it) and the preview pill centred.
- 064 Platform tools: "Platform" sidebar section and ⌘K items for platform admins (Organisations, Moderation, Games library, Bin; `PLATFORM_NAV` in `src/lib/orgNav.ts`), Studio 2.0 / Copilot columns on the Organisations list, switches first on an organisation's page.
- 065 Tester handover: Bendie Demo Org on TEST (`docs/bendie-revamp/tools/seed_demo_org.py`, re-runnable; 3 events), Studio 2.0 and Copilot in organisation Settings (switches for platform admins, On/Off for others), guided tours (`src/lib/tours/tours.ts`, `src/components/tour/TourProvider.tsx`; "What's new in Studio 2.0" and "Platform tools").
- 066 Delete events and organisations with a 30-day bin (`supabase/migrations/event_org_bin.sql`, applied to TEST; runbook migration 5), `src/lib/bin.ts`, Bin page `/portal/bin`, type-to-confirm in the shared confirm dialog.
- Fix (2026-12-10): switching layout did nothing straight after signing in. Cause: the `studio_shell` cookie is scoped to `/portal`; after the client-side navigation from `/auth/login`, Chromium's `document.cookie` leaves `/portal` cookies out until a full page load, so the read-back check failed. `writeShellCookie` in `src/components/shell/ShellContext.tsx` now uses `navigator.cookieEnabled`. Verified locally and on the test site.
- `.env.vercel` added to `.gitignore`.

## Tester environment (set up 2026-12-09/10)

- Vercel project `bendie-portal` (team stawi15's projects). Vercel MCP added for this project (local scope).
- Environment variables: the 5 database settings are Production-only (live values). Preview copies for branch `redesign` hold TEST values plus `AI_ENABLED`, the AI keys and Sentry (`NEXT_PUBLIC_SENTRY_ENVIRONMENT=preview`). Not marked Sensitive yet (optional tidy-up).
- `test.studio.bendie.app` → branch `redesign` (DNS at GoDaddy: TXT `_vercel` + CNAME `test.studio`). Vercel Authentication turned OFF; all old previews that used the live database were deleted first. Every push to `redesign` updates the test site.
- Test Supabase redirect URL includes `https://test.studio.bendie.app/**`.
- Tester accounts on TEST (platform admins, land in Bendie Demo Org): esther.mwangi@, luther@, edwin@stawiexperiences.com. Passwords live only in `~/.bendie-env/tester-passwords.txt` (outside the repo). Test Supabase uses the built-in mailer, so password-reset emails may not arrive; reset passwords by hand if asked.
- Production (`studio.bendie.app`, built from `main`) is unchanged.

## Decisions made

- Testers use the TEST databases only; live data stays untouched until the runbook.
- Preview settings are branch-scoped to `redesign` (Vercel only allows Preview for a branch-scoped setting).
- Vercel Authentication off instead of per-build share links (custom preview domains are protected under Standard Protection; the exception is a paid add-on).
- 066: deleting an event keeps its Planner side and unlinks it; expired bin items are purged when the bin opens (no pg_cron on test).

## Problems solved

- Branch-scoped Vercel variables can't also tick Production: pick the branch only.
- GoDaddy TXT value lost its `vc-domain-` prefix once; check with `dig TXT _vercel.bendie.app @ns77.domaincontrol.com`.
- The Vercel MCP has no "delete deployment"; use `npx vercel remove --yes --scope stawi15s-projects <urls>`.

## Current state

- `redesign` is pushed and in sync with GitHub (last commit `00bb894`). The test site serves it.
- Known 066 limits: uploaded photos stay in storage after a permanent delete; no scheduled purge.

## Next session starts with

- Testers use `test.studio.bendie.app`; collect their feedback.
- Pilot stage 1 sessions (`specs/049-pilot/session-guide.md`).
- When asked: PR `redesign` → `main` and the production runbook (`specs/062-rollout/runbook.md`: 5 migrations, then AI and Sentry settings in Production).

## Open questions

- Re-run the organisation-admin event-details proposal check (`specs/061-organiser-content-rights/evidence/v061-event-details.py`) when AI capacity allows.
- Rotate the AI keys and test service keys (they passed through a chat session on 2026-12-09) if the developer wants to be strict.
- Optional: mark the Preview secrets as Sensitive in Vercel; delete the local `.env.vercel`.
