# Agenda Contract (033)

## `src/lib/agenda.ts`

All data functions take `client` first and run under the caller's RLS. They never use the service role.

| Function | Returns |
|---|---|
| `listAgenda(client, eventId, signal?)` | `AgendaData` (with per-part error flags) |
| `getEventDates(client, eventId)` | `EventDates \| null` |
| `listSessionSpeakerLinks(client, sessionId)` | `{ data: SessionSpeakerLink[] } \| { error }` |
| `saveSession(client, args)` | `{ ok: true, sessionId, removedPeople } \| { ok: false, stage, message, sessionId? }`; speaker-link problems are reported through `args.onWarning` |
| `reloadSessionForRetry(client, sessionId)` | `{ session, links }` after a new session's rooms failed |
| `deleteSession(client, id)` | `{ error? }` |
| `parseAgendaCsvRow(raw, rowIndex, speakers)`, `refineAgendaCsv(results)`, `importAgendaAll(client, eventId, rows, sessions)` | today's import behaviour |
| `validateSessionForm`, `sessionToForm`, `formToPayload`, `nextSessionForm`, `leadSpeakerId`, `matchesSessionSearch`, `applyAgendaFilters`, `dayGroups`, `effectiveDay`, `sessionSortValue`, `findConflicts`, `conflictText` | pure, unit tested |
| `toLocal`, `dateKeyOf`, `formatDateLabel`, `formatTimeOnly` | browser-local time helpers (today's) |
| `BLOCK_TYPES`, `BLOCK_TYPE_LABELS`, `BLOCK_COLOR`, `BLOCK_ACCENT`, `SPEAKER_TYPES`, `SPEAKER_TYPE_LABELS`, `AGENDA_CSV_COLUMNS`, `AGENDA_CSV_SAMPLES`, `EMPTY_SESSION_FORM` | constants |

## `useRecordParam(param)` (`src/components/data/useRecordParam.ts`)

It returns:
- `openId`: an id, `'new'` or `null`;
- `open(id)`: asks first when there are unsaved changes; pushes when opening from the list, replaces when switching records;
- `close()`: asks first;
- `leave()`: closes without asking;
- `replaceWith(id)`: after saving a new record;
- `clearUnknown(message)`: for a missing record.

It also handles the deep-link history swap and the guarded Back/Forward. Speakers (`speaker`) and Agenda (`session`) use it.

## URL

`?session=<uuid>|new` on `/portal/events/[eventId]/agenda` in v2 only. Other parameters are kept.
