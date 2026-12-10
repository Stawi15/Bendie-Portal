# Studio 2.0 rollout runbook (Phase 10)

For: whoever deploys Bendie Studio (developer). Written 2026-12-07. Every step says how to check it. Nothing here turns Studio 2.0 or the Copilot on for anyone by itself: both stay off until a Stawi admin switches them on per organisation.

## 0. Before production (stage 1, test environment)
- [ ] Run the pilot organiser sessions on **test** (`specs/049-pilot/session-guide.md`, including the new tasks 9–11 below) and record results in `specs/049-pilot/session-results.md`.
- [ ] The two ratings ("I knew what to do next", "I found what I needed") are equal or higher in Studio 2.0.
- [ ] Sentry (project `bendie-studio`, environment `test`): no new error types from the sessions.

## 1. Code
- [ ] Push `redesign` and open a pull request `redesign → main` (269+ commits). Review the summary per feature in `specs/0xx-*/verification.md`.
- [ ] Merge, then deploy `main` as usual.
- Check: the site loads; signing in works; the current layout is unchanged for everyone (Studio 2.0 is off until step 4).

## 2. Database (Bendie **production** project), in this order
Run each file in the production project's SQL editor. All are additive (new tables or new policies; nothing existing is changed or removed).

| # | File | Adds | Check (SQL) |
|---|---|---|---|
| 1 | `supabase/migrations/studio2_organization_pilot.sql` | `organization_studio2` (pilot switch) | `select count(*) from organization_studio2;` → 0 rows; `select relrowsecurity from pg_class where relname='organization_studio2';` → true |
| 2 | `supabase/migrations/ai_copilot_foundation.sql` | `organization_ai` (Copilot switch), `ai_action_log` (usage records, no text), `ai_org_usage()` | `select count(*) from organization_ai;` → 0; `select proname from pg_proc where proname='ai_org_usage';` → 1 row |
| 3 | `supabase/migrations/ai_proposals.sql` | `ai_proposals` (Copilot change proposals) | `select count(*) from pg_policies where tablename='ai_proposals';` → 3; trigger `ai_proposals_freeze` exists |
| 4 | `supabase/migrations/organiser_faqs_speakers.sql` | Write policies: event hosts/organisers/admins can edit their event's FAQs and speakers | `select policyname from pg_policies where policyname in ('faqs_write_event_organisers','facilitators_write_event_organisers');` → 2 rows |
| 5 | `supabase/migrations/event_org_bin.sql` (066) | Delete events and organisations with a 30-day bin: `deleted_at`/`deleted_by` columns, 4 restrictive "not in bin" policies, 11 bin functions | The 3 checks at the end of the file → 4, 4, 11 |
| 6 | `supabase/migrations/copilot_attachments_limits.sql` (067a) | `ai_action_log.attachments` (counts only), index `ai_action_log_user_created`, `ai_user_usage()` (per-person limits; without it every AI request is refused with 503) | `select proname from pg_proc where proname='ai_user_usage';` → 1 row; `select column_name from information_schema.columns where table_name='ai_action_log' and column_name='attachments';` → 1 row |

**Order matters for migration 6:** apply it to production **before** the 067a code is deployed. The code checks each person's limits through `ai_user_usage()` and fails closed: without the function every Copilot, Read a document, brief and draft request is refused ("Copilot is unavailable"), and the server log says `ai_user_usage() is missing`. Run its two checks first, then merge.

Note on 4: it changes who can edit (organisers gain FAQ and speaker editing in the current layout too). That is the developer's decision of 2026-12-07.

## 3. Settings (hosting environment)
Names only (values from the providers' dashboards; never commit them). See `.env.example`.
- [ ] `NEXT_PUBLIC_SENTRY_DSN` (project `bendie-studio`), `NEXT_PUBLIC_SENTRY_ENVIRONMENT=production`.
- [ ] `AI_ENABLED=false` to start (the Copilot stays off everywhere). When it's time: `AI_ENABLED=true` plus the provider keys (`QWEN_API_KEY`, `GEMINI_API_KEY`, optionally `GEMINI_API_KEY2`, `GROK_API_KEY`, `OPEN_API_KEY`) and limits (`AI_MONTHLY_TOKEN_LIMIT`, `AI_LAST_RESORT_DAILY_TOKENS`).
- Before real client data goes through the AI: provider plans whose terms don't use submitted content for training (free plans may), and the data-protection points in doc 32 (Stawi holds a Kenya data handler licence; record the providers as processors).

## 4. Smoke test on production (as a Stawi admin)
- [ ] Account menu → "Try the new layout": Studio 2.0 opens; switch back works.
- [ ] An organisation not in the pilot: its members see no "Try the new layout".
- [ ] An organisation admin page shows the "Studio 2.0 pilot" and "Copilot" cards, both Off.
- [ ] Bin (066): Platform › Bin opens and is empty; an event's details page shows "Delete this event" (don't press it on a real event).
- [ ] Sentry receives a test error from `production` (optional: trigger one from the browser console on a test page).

## 5. Turn it on for the friendly client
- [ ] The client agrees (told it's a pilot, what's new, and that they can switch back from the account menu).
- [ ] Their organisation page → "Studio 2.0 pilot" On. (Copilot stays Off unless agreed separately; if On, `AI_ENABLED=true` and keys set.)
- [ ] Watch Sentry daily for a week (environment `production`, tag `studio_org` = their organisation).
- [ ] After a week: the two questions; decide to continue, widen or switch off.

## Rollback
- Studio 2.0 for an organisation: its "Studio 2.0 pilot" switch Off (everyone there goes back to the current layout at once).
- Copilot: the organisation's "Copilot" switch Off, or `AI_ENABLED=false` for everyone.
- Code: redeploy the previous `main`. The migrations can stay (additive; unused tables are harmless). Migration 5 can be undone by dropping its 4 `*_not_in_bin*` policies (binned items reappear; restore them first). Migration 4 can be undone with `drop policy faqs_write_event_organisers on faqs; drop policy facilitators_write_event_organisers on facilitators;`.
