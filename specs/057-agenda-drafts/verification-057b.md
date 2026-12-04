# Verification: 057b Run-of-show draft with Copilot

Test environment, 2026-12-04, on "tester" (Bendie + Planner, Planner event 1). Its Planner programme was empty, so the check added five "ZZ057" programme items through the app's own Planner Agenda API and removed them through the app afterwards (Planner test DB checked: 0 programme items, 0 production rows). Nothing was imported.

## Static
tsc and lint clean; vitest 335 (+4 in `runOfShowDraft.test.ts`); `next build` passes. No migration, no new dependency. The draft route now serves both kinds through one draft → check → repair flow (`ai-draft/route.ts`).

## Browser (`evidence/checks-057b.json`): 11/11 (second run)
- **R0** The Planner production import offers "Draft with Copilot".
- **R2** No Planner programme: "Add the programme in Bendie Planner’s Agenda first, then draft the run of show." (no model call).
- **S0/S1** Test programme added (5 items) and removed (5/5) through the app.
- **R1** "One production row per session, a 15-minute soundcheck before the opening keynote, handheld mics for the panel, lapel mics for keynotes and talks, slides on the main screen for talks and keynotes, a flip chart in the workshop": 6 rows in 14 s (5 sessions + the soundcheck at 08:45–09:00), all on the programme's day; **R1c** participants only the programme's speakers; **R1d** all 6 ready by the production import's own checks; **R1e** "Internal: these rows stay in Bendie Planner; attendees never see them."; **R1f** mics on the keynote, panel and talk, slides on the two talks/keynotes (`run-of-show-draft.png`).
- **E0** no page errors.

## Provider capacity
The first run failed: Gemini overloaded (503) twice, Groq timed out twice (20 s each) and OpenAI has no credit, so the organiser saw "Copilot couldn’t draft the run of show right now (the AI providers are busy)". A minute later it worked. Timeouts don't trigger the busy wait (only 429/503 do). Same conclusion as 057a: credit or paid plans before regular use.

## Walk-through (both layouts)
See below.
