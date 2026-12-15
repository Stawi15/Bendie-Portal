# Data model: 067c sorter

There are no database changes and no migration. Everything below lives in code: as pure types, in the request, or in browser memory.

## Destination (registry, `src/lib/ai/sorter/destinations.ts`)

| Key | Label | Save path | Section / page | Planner | Fields offered to the AI (import column keys) |
|---|---|---|---|---|---|
| `event_details` | Event details | proposal | basics | no | `description`, `location` (the 059 `EVENT_FIELDS`) |
| `speakers` | Speakers | proposal (existing speakers: `bio`, `job_title`, `organization`) + import (new) | facilitators | no | `SPEAKER_CSV_COLUMNS` minus `avatar_url` |
| `faqs` | FAQs | proposal | faqs | no | `question`, `answer` |
| `sessions` | Agenda sessions | import | agenda | no | `AGENDA_CSV_COLUMNS` minus `accent_color`, `breakout_room`, `room_capacity`, `room_facilitator` |
| `participants` | Participants | import | planner-people | yes | `PEOPLE_CSV_COLUMNS` minus the sensitive keys (`passport`, `dietaryRequirements`, `gender`; the browser places these, see R8) |
| `flights` | Flights | import | planner-logistics (flights) | yes | `FLIGHT_CSV_COLUMNS` (`participant` is filled in by the browser for sheets) |
| `hotels` | Hotel stays | import | planner-logistics (hotels) | yes | `HOTEL_CSV_COLUMNS` |
| `vendors` | Vendors | import | planner-vendors | yes | `VENDOR_CSV_COLUMNS` minus `sortOrder` |
| `tasks` | Tasks | import | planner-tasks | yes | `TASK_CSV_COLUMNS` |
| `checklist` | Checklist | import | planner-checklist | yes | `CHECKLIST_CSV_COLUMNS` minus `sortOrder`, `ownerName` |

- The order of the rows is the card order (FR-002). The Planner rows are offered only when the event uses Planner.
- **Fixed-choice fields** (constants allowed): `flights.flightType` ∈ {arrival, departure}; `hotels.accommodationRequired` ∈ {true, false}.

## `sort_material` arguments (from the model, checked)

```ts
type SortArgs = {
  intro: string;                       // ≤ 300 chars, passed through safeIntro (no numbers)
  columns?: Array<{                    // sheet placements: names only
    sheet: string; tab?: string;       // an attached sheet in the catalog
    column: string;                    // a shared (ticked, not sensitive) column of that sheet
    destination: DestinationKey;       // import destinations only
    field: string;                     // a field of that destination
    set?: 1 | 2;                       // a second row set (for example departure flights)
  }>;
  constants?: Array<{ destination: DestinationKey; set?: 1 | 2; field: string; value: string }>; // fixed-choice fields only
  items?: Array<{                      // from document and pasted text
    destination: DestinationKey;
    values: Record<string, string>;    // field → value, each ≤ the field's limit
  }>;
  notPlaced?: Array<{ what: string; reason: string }>; // ≤ 30, each ≤ 120 chars
};
```

**Limits:** 60 columns, 10 constants, 200 items, 30 not-placed entries. Anything over the limits is cut and counted.

## Check result (`checkSort(args, ctx)`, pure, `src/lib/ai/sorter/check.ts`)

```ts
type CheckedSort = {
  intro: string;
  columns: SortArgs['columns'];        // only valid placements
  constants: SortArgs['constants'];
  importItems: Record<DestinationKey, Record<string, string>[]>; // grounded values only
  proposalItems: { event_details?: Record<string, string>; speakers?: Record<string, string>[]; faqs?: { question: string; answer: string }[] };
  notImported: Array<{ what: string; reason: string }>;          // model's notPlaced + refused parts
  leftOut: number;                     // values dropped because they could not be found in the source
};
```

**Rules:**
- Unknown destination, or a Planner destination when the event has no Planner → goes to `notImported` with "not a place Copilot can import to" or "event isn't linked to Bendie Planner".
- Unknown field, or a sensitive field → the value is dropped and goes to `notImported`.
- A column that isn't in the sheet catalog (unticked, withheld or unknown) → goes to `notImported` with "column not shared".
- Item values are grounded (R5). Empty items after the check are dropped.
- Speaker items are split by the server. Speakers that already exist (matched by name) go to `proposalItems.speakers` (`bio`, `job_title`, `organization`). The rest go to `importItems.speakers`.

## Reply payload (`CopilotReply.sort`)

```ts
type SortPayload = {
  intro: string;
  columns: CheckedSort['columns'];
  constants: CheckedSort['constants'];
  importItems: CheckedSort['importItems'];
  proposalIds: Partial<Record<'event_details' | 'speakers' | 'faqs', string>>; // ids of proposals in reply.proposals
  notImported: CheckedSort['notImported'];
  leftOut: number;
  blankedIds: number;                  // from the browser's attachment prep, echoed back by the client
  cannot: DestinationKey[];            // destinations this organiser can't save to (proposal kinds not allowed)
};
```

## Sort result (browser, `buildSortGroups`, pure, `src/lib/ai/sorter/build.ts`)

```ts
type SortGroup = {
  destination: DestinationKey;
  from: string[];                       // attachment names
  path: 'proposal' | 'import';
  newRows: Record<string, string>[];    // in import column keys
  already: Array<{ row: Record<string, string>; recordLabel: string; differences: Array<{ field: string; current: string; incoming: string }> }>;
  unclear: number;
  missingRequired: number;              // rows left out because a required field was empty
  proposalId?: string;
  state: 'to_review' | 'done' | 'cannot' | 'empty';
  note?: string;                        // "Import participants first", "You can't add to this list", "N placed without being shared"
};
```

- **Sheet rows:** for each sheet and each `set`, the browser builds a row per sheet row. It takes the placed columns and the constants. For flights and hotels it adds `participant` from the row's email column (or, when there is none, the full name column) placed on participants. For participants it adds the R8 sensitive cells.
- **Prose rows:** `importItems` as given.
- **Matching:** each group is matched with R7, which splits rows into `newRows`, `already` and `unclear`.

## Hand-off (browser memory, `src/lib/copilotImport.ts`)

```ts
type HandOff = { eventId: string; destination: DestinationKey; headers: string[]; rows: Record<string, string>[]; note: string; groupKey: string };
```

- It is held in a module `Map` and read once by the page. It is removed after reading, and on `clear` when the conversation is cleared.
- Completion is reported back with `markDone(groupKey)`, and the Provider subscribes to it.
