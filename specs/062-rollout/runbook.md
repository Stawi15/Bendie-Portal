# Bendie Studio rollout runbook (Phase 10)

For: whoever deploys Bendie Studio (developer). Written 2026-12-07; updated 2026-12-17 for 071 (one layout). Every step says how to check it.

Since 071 there is one layout: after deploying, **everyone sees Bendie Studio** (the Studio 2.0 design). There is no per-organisation layout switch and no "Try the new layout". The Copilot still stays off until a Stawi admin switches it on per organisation.

## 0. Before production (stage 1, test environment)
- [ ] Run the pilot organiser sessions on **test** (`specs/049-pilot/session-guide.md`: one layout, each task timed once) and record results in `specs/049-pilot/session-results.md`.
- [ ] Task times and the two ratings ("I knew what to do next", "I found what I needed") are equal or better than the old-layout baselines in `docs/bendie-revamp/baselines/`.
- [ ] Sentry (project `bendie-studio`, environment `test`): no new error types from the sessions.

## 1. Code
- [ ] Push `redesign` and open a pull request `redesign → main` (269+ commits). Review the summary per feature in `specs/0xx-*/verification.md`.
- [ ] Merge, then deploy `main` as usual.
- Check: the site loads; signing in works; every organisation opens in Bendie Studio. Old `studio_shell` cookies and `?shell=` links are ignored.

## 2. Database (Bendie **production** project), in this order
Run each file in the production project's SQL editor. 1–5 are additive (new tables or new policies; nothing existing is changed or removed). 6 replaces 4 existing policies; see its pre-check.

| # | File | Adds | Check (SQL) |
|---|---|---|---|
| 1 (was 2) | `supabase/migrations/ai_copilot_foundation.sql` | `organization_ai` (Copilot switch), `ai_action_log` (usage records, no text), `ai_org_usage()` | `select count(*) from organization_ai;` → 0; `select proname from pg_proc where proname='ai_org_usage';` → 1 row |
| 2 (was 3) | `supabase/migrations/ai_proposals.sql` | `ai_proposals` (Copilot change proposals) | `select count(*) from pg_policies where tablename='ai_proposals';` → 3; trigger `ai_proposals_freeze` exists |
| 3 (was 4) | `supabase/migrations/organiser_faqs_speakers.sql` | Write policies: event hosts/organisers/admins can edit their event's FAQs and speakers | `select policyname from pg_policies where policyname in ('faqs_write_event_organisers','facilitators_write_event_organisers');` → 2 rows |
| 4 (was 5) | `supabase/migrations/event_org_bin.sql` (066) | Delete events and organisations with a 30-day bin: `deleted_at`/`deleted_by` columns, 4 restrictive "not in bin" policies, 11 bin functions | The 3 checks at the end of the file → 4, 4, 11 |
| 5 (was 6) | `supabase/migrations/copilot_attachments_limits.sql` (067a) | `ai_action_log.attachments` (counts only), index `ai_action_log_user_created`, `ai_user_usage()` (per-person limits; without it every AI request is refused with 503) | `select proname from pg_proc where proname='ai_user_usage';` → 1 row; `select column_name from information_schema.columns where table_name='ai_action_log' and column_name='attachments';` → 1 row |
| 6 | `supabase/migrations/zz_org_library_activity_access.sql` (072) | Library, Activity and Teams access: helpers `is_organization_staff()` and `can_use_org_library()`; 10 policies (org admins and event organisers can list, pick and upload Library images — plain members can't; org admins delete; Activity read by org admins, direct inserts by platform admins only; Teams read by staff only); removes 4 older policies (`System can insert organization audit log entries`, `org_assets_public_read`, `teams_select_org_member`, `team_members_select_org_member`). **Changes existing rules**, unlike 1–5. | **First** the read-only pre-check (below). After: the post-check in the file → 10, 0, 2 |

**Order matters for migration 5 (was 6):** apply it to production **before** the 067a code is deployed. The code checks each person's limits through `ai_user_usage()` and fails closed: without the function every Copilot, Read a document, brief and draft request is refused ("Copilot is unavailable"), and the server log says `ai_user_usage() is missing`. Run its two checks first, then merge.

**Migration 6 (072): pre-check, then apply, then deploy.**
1. Run the read-only pre-check from `specs/072-library-activity-access/contracts/access-rules.md` ("Production pre-check") in production. It must return exactly the "Before" set (23 rows, as recorded in `specs/072-library-activity-access/evidence/before-policies.md`). **If anything differs, stop** and compare with TEST before going on.
2. Apply `zz_org_library_activity_access.sql` (it can be run again safely), then its post-check → 10, 0, 2.
3. Only then deploy the 072 code. The code hides Activity and Library Delete from people the new rules refuse; deployed without the migration, org admins would see an empty Activity and Library.

Note on 3 (was 4): it changes who can edit (organisers gain FAQ and speaker editing). That is the developer's decision of 2026-12-07.

Not applied to production (071): `studio2_organization_pilot.sql`, the old migration 1. The per-organisation Studio 2.0 switch was removed, so production never needs `organization_studio2`. The file and the TEST table stay as history; nothing reads them.

## 3. Settings (hosting environment)
Names only (values from the providers' dashboards; never commit them). See `.env.example`.
- [ ] `NEXT_PUBLIC_SENTRY_DSN` (project `bendie-studio`), `NEXT_PUBLIC_SENTRY_ENVIRONMENT=production`.
- [ ] `AI_ENABLED=false` to start (the Copilot stays off everywhere). When it's time: `AI_ENABLED=true` plus the provider keys (`QWEN_API_KEY`, `GEMINI_API_KEY`, optionally `GEMINI_API_KEY2`, `GROK_API_KEY`, `OPEN_API_KEY`) and limits (`AI_MONTHLY_TOKEN_LIMIT`, `AI_LAST_RESORT_DAILY_TOKENS`).
- Before real client data goes through the AI: provider plans whose terms don't use submitted content for training (free plans may), and the data-protection points in doc 32 (Stawi holds a Kenya data handler licence; record the providers as processors).

## 4. Smoke test on production (as a Stawi admin)
- [ ] Home, an event and Settings open in Bendie Studio (sidebar and canvas); the account menu has no layout option.
- [ ] An organisation admin page shows the "Copilot" card, Off. Platform › Organisations has a Copilot column and no Studio 2.0 column.
- [ ] Bin (066): Platform › Bin opens and is empty; an event's details page shows "Delete this event" (don't press it on a real event).
- [ ] Library (072): as an organisation admin (not a Stawi admin), the Library lists the organisation's images and Upload works; Delete is shown. Activity opens and lists the upload. Delete the test image afterwards.
- [ ] Sentry receives a test error from `production` (optional: trigger one from the browser console on a test page).

## 5. The Copilot for the friendly client
- [ ] The client agrees to try the Copilot (told what it does: it reads and drafts, and never changes anything without approval).
- [ ] `AI_ENABLED=true` and the provider keys are set (§3), then their organisation page → "Copilot" On.
- [ ] Watch Sentry daily for a week (environment `production`, tag `studio_org` = their organisation).
- [ ] After a week: the two questions; decide to continue, widen or switch the Copilot off.

## Rollback
- Layout: there is no per-organisation layout rollback any more. To go back, redeploy the previous `main` (below).
- Copilot: the organisation's "Copilot" switch Off, or `AI_ENABLED=false` for everyone.
- Code: redeploy the previous `main`. The migrations can stay (additive; unused tables are harmless). Migration 4 (was 5) can be undone by dropping its 4 `*_not_in_bin*` policies (binned items reappear; restore them first). Migration 3 (was 4) can be undone with `drop policy faqs_write_event_organisers on faqs; drop policy facilitators_write_event_organisers on facilitators;`.
- Migration 6 (072): run the rollback section at the end of `zz_org_library_activity_access.sql` (drops the 10 new policies and 2 helpers, restores the 4 old policies), then redeploy the previous `main`. Do both: the 072 code on the old rules shows org admins an empty Library and Activity.
