# Data Model: Agenda Table and Inspector (033)

No schema change. The types below live in `src/lib/agenda.ts`.

| Type | Fields | Source |
|---|---|---|
| `AgendaSession` | id, title, description, starts_at, ends_at, location, block_type, audience, facilitator_id, accent_color, display_order, breakout_mode, agenda_session_speakers[{facilitator_id, display_order}] | `agenda_sessions` with the embedded links (today's select) |
| `AgendaSpeaker` | id, full_name, email | `facilitators` |
| `SessionSpeakerLink` | key, dbId, facilitator_id, speaker_type | `agenda_session_speakers` (loaded when a session opens) |
| `SessionForm` | title, description, starts_at, ends_at (datetime-local strings), location, block_type, audience, accent_color | form state |
| `AgendaData` | sessions, speakers, roomRows, itemRows, assignments, attendeeIds, plus the error flags sessions, speakers, rooms, assignments | `listAgenda` |
| `EventDates` | starts_at, ends_at (nullable) | `events` |
| `Conflict` | `{kind:'location', otherId, location}` · `{kind:'speaker', otherId, speakerId}` · `{kind:'outside_dates'}` | derived |
| `AgendaFilters` | type (block type or null), format ('regular' \| 'breakout' \| null), conflictsOnly | UI |

## Rules (one place)

- **`validateSessionForm`:**
  - the title is required: "Give the session a title.";
  - the start is required: "Choose when the session starts.";
  - the end is required: "Choose when the session ends.";
  - the end must be after the start: "The end must be after the start."
- **Breakout:** a breakout needs at least one room; the rooms must pass `validateRoomForms`. Both messages are today's.
- **Lead speaker:** the session's `facilitator_id` is the first linked speaker. `leadSpeakerId` falls back to the first link when `facilitator_id` is empty.
- **New sessions:** `display_order` is the current session count, as today.
- **Save & add another:**
  - the next session starts at the previous end and keeps the same length, type and location;
  - the title, description, speakers and rooms are cleared;
  - the format goes back to regular.
- **Import:** columns, samples, row parse and refine, grouping by `sessionMatchKey`, matching to update, `replaceSessionSpeakers`, `save_breakout_rooms` with `p_prune: false`. All of these keep today's behaviour.
