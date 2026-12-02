# Verification: 043 Planner editing in the side panel

Test environment only.

**Test data:**
- The checks typed into every editor but saved only on Tasks: a "ZZ043 panel task" was added, edited and deleted through the panel.
- A debugging run also left a "ZZ043 dbg task". It was deleted through the app afterwards; 0 ZZ043 tasks remain.

## Static (2026-12-02)
- tsc clean; lint clean on the changed files; vitest 238; `next build` passes (worktree).
- The dialog path is unchanged apart from the discard wording moving into a shared constant (same text).

## Browser (`evidence/checks.json`): 40/40
| Area | Checks |
|---|---|
| Every Planner editor: Participants (new), Ground transport movement, Tasks, Vendors, Checklist, Production, Planner agenda | opens in the side panel (docked, list visible, no floating dialog); Escape with typing asks "Discard your changes?" and Keep editing keeps it; leaving the page with typing asks first (unsaved-changes guard); Cancel closes |
| Flights, Hotels | open in the side panel; on this event they show today's "add a participant first" message (no participants), so only open/close was checked |
| Save path (Tasks) | save closes the panel and the task appears; editing opens it in the panel; delete asks in a confirmation above the panel; deleted |
| Others | phone: the editor is a full-width sheet; no page errors; a Bendie page in Studio 2.0 keeps its dialog; the current layout keeps the centred dialog |

One run showed a stray floating dialog on the Planner agenda, but two later runs and a targeted check didn't reproduce it.

## Walk-through (production build, parallel, ~6 min), against 042
- **v1:** 252/252. One difference: event staff › Summit › Planner logistics was captured at 2.1 s, before the client redirect. Checked directly afterwards: it redirects to the dashboard as before.
- **v2:** 252/252. One page (Tester › Planner agenda) was captured mid-load.

## Review fix 3 (2026-12-02, approved "merge 043, fix 3")
Every Studio 2.0 event page now opens `FormModal` forms in the side panel, not only Planner pages. This covers the Bendie pages not yet rebuilt: Activities, Excursions, Networking, Notifications, Games, the people dialogs on Attendees & access, and the Bendie Planner link page. The width rules:
- forms written for the default wide dialog (`max-w-3xl`) get a **560 px** panel (`RightPanel.Portal size="wide"`);
- narrower forms get the usual 400 px;
- **tools wider than that stay dialogs**: the agenda's room editor (`max-w-4xl`, opened from the session panel), breakout assignments (`max-w-5xl`) and the theme designer (`max-w-6xl`).

No form component changed.

Checks (`evidence/bendie/checks.json`): **29/29**
- Activities, Excursions category, Networking question, Notifications, Attendee profile (edit) and Games (new quiz game) each open in the panel; Escape asks first; leaving the page asks first; Cancel closes.
- Panel widths: 560 px for Activities and Networking, 400 px for the others.
- The room editor stays a dialog above the session panel. To show its button, a regular session was switched to breakout in the panel and discarded without saving.
- The theme designer stays a dialog; there were no page errors; the current layout keeps the centred dialog.

Walk-through against the first 043 run: v1 and v2 252/252. All four differences are that run's mid-load captures, now loaded (including the event-staff redirect).
