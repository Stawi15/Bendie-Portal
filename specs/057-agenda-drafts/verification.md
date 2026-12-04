# Verification: 057a Agenda draft with Copilot

Test environment (Studio Test Summit 2027: 10–11 March, 8 speakers, 10 sessions), 2026-12-04. Nothing was imported (checks stop at the preview). The test events the checks created ("ZZ057 No dates") were removed with the test-only clean-up tool after each run.

## Static
tsc and lint clean; vitest 330 (+7 in `agendaDraft.test.ts`); `next build` passes. No migration, no new dependency.

## Browser (`evidence/checks-057a.json`)
Two full runs 9/9, a third 8/9 (A2 hit provider capacity, see below); A2 alone passed twice after the last fix.
- **A0** The Agenda import window offers "Draft with Copilot"; **A4** the Speakers import doesn't (document tab only).
- **A1** "Day two: a 09:00 keynote… three parallel workshops… lunch at 12:30… closing panel at 14:00": 5–6 rows in 13–23 s, all on 11 March, **A1b** only speakers from Speakers, **A1c** all rows ready by the agenda's own checks; real clashes with existing day-two sessions shown as warnings (e.g. "“Lunch” and “Networking lunch” are both in Garden at 12:30 on 11 Mar."), **A1d** draft wording, no source column (`agenda-draft.png`).
- **A2** Planted problems ("both workshops in Room 3 at 11:00", "a speaker called Invented Person"): after the repair round both workshops are kept in different rooms, and the session is kept without the invented speaker (one run left a clash with an existing session, shown as a warning) (`agenda-draft-planted.png`).
- **A3** An event without dates: "Set the event’s dates first (Event details), then draft the agenda." No model call.
- **E0** no page errors. Usage records: `draft:agenda` with both rounds' tokens.

## Found and fixed while testing
1. **The repair round returned the existing sessions too**, which then "clashed" with themselves. The repair message now asks for the new rows only, and drafted rows that repeat an existing session (same title and start) are dropped deterministically; the preview says how many.
2. **Parallel sessions all titled "Workshop"** were read by the agenda import as rooms of one breakout session (and rejected). The instructions now ask for different titles (or breakout rooms), and the checker flags it so the repair round fixes it.
3. **The repair removed requested sessions** instead of moving them. It's now told to keep every requested session, move it to another room or time, and leave out only speakers who aren't on the list; first-round rules say the same.
4. **The draft tab used the document wording** for errors ("couldn't read the document"); it now says "Copilot couldn’t draft the agenda right now (the AI providers are busy)…".

## Provider capacity (free plans)
A draft takes 2 model calls (draft + repair). Two drafts within a minute exhausted Groq's free per-minute output while Gemini's free plan was overloaded (503), and OpenAI has no credit: the second draft then showed the "providers are busy" message. The chain and message are correct; capacity needs paid plans or OpenAI credit before a pilot uses this regularly.

## Review fix (developer: "fix all the necessary fixes")
- **Finding 1 (capacity):** when every provider fails only because it's busy (429, not "no credit") or overloaded (503), the chain now waits as long as they ask (at most 15 s, within the 60 s limit per question) and tries once more, instead of giving up at once. Applies to every Copilot feature. Unit-tested (`busyWaitSeconds`, 7 cases). Full run afterwards: 9/9 with A1 and A2 back to back (the providers had capacity this time, so the wait didn't trigger live). Credit or paid plans are still needed for regular use.
- Findings 2 (a remaining clash, always shown) and 3 (browser time zone, the agenda's rule since 032): no change.

## Walk-through (both layouts), against the icon-fix runs
- **Current layout:** 252 pages, all 200, 70 console errors as before, no differences.
- **Studio 2.0:** 252 pages, all 200, 70 console errors as before; the usual Planner page caught mid-load.
