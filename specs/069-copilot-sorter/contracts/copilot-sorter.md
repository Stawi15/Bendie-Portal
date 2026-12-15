# Contract: `sort_material` and the sort reply

## Tool definition (offered to the model)

```json
{
  "type": "function",
  "function": {
    "name": "sort_material",
    "description": "When the organiser asks where attached or pasted material goes (or to add, file or sort it into the event), say where each part belongs. Sheets: place columns by name only. Text: copy values exactly as written. Never invent values. Put anything you can't place in notPlaced.",
    "parameters": {
      "type": "object",
      "properties": {
        "intro": { "type": "string", "description": "One sentence, no numbers." },
        "columns": { "type": "array", "items": { "type": "object", "properties": {
          "sheet": { "type": "string" }, "tab": { "type": "string" }, "column": { "type": "string" },
          "destination": { "type": "string", "enum": ["sessions","speakers","participants","flights","hotels","vendors","tasks","checklist"] },
          "field": { "type": "string" }, "set": { "type": "integer", "enum": [1, 2] } },
          "required": ["sheet","column","destination","field"] } },
        "constants": { "type": "array", "items": { "type": "object", "properties": {
          "destination": { "type": "string" }, "set": { "type": "integer" }, "field": { "type": "string" }, "value": { "type": "string" } },
          "required": ["destination","field","value"] } },
        "items": { "type": "array", "items": { "type": "object", "properties": {
          "destination": { "type": "string", "enum": ["event_details","speakers","faqs","sessions","participants","flights","hotels","vendors","tasks","checklist"] },
          "values": { "type": "object", "additionalProperties": { "type": "string" } } },
          "required": ["destination","values"] } },
        "notPlaced": { "type": "array", "items": { "type": "object", "properties": {
          "what": { "type": "string" }, "reason": { "type": "string" } }, "required": ["what","reason"] } }
      },
      "required": ["intro"]
    }
  }
}
```

The fields allowed for each destination are listed in the system prompt from the registry (names and labels only), next to 067b's catalog. Planner destinations are listed only for events that use Planner.

## Server behaviour

1. `tools.ts` handles the `sort_material` case:
   - runs `checkSort(args, { catalog, planner, source })`, where `source` is the organiser's messages plus this turn's shared document and pasted text (R4);
   - builds proposals from `proposalItems` with the existing builders, for the proposal kinds this organiser may use;
   - records the rest as `cannot`.
2. `orchestrator.ts`:
   - **Passing check:** returns at once with `{ reply: intro, sort: SortPayload, proposals, links: [], tools }`.
   - **Failing check** (nothing usable, malformed): returns the reason to the model within the existing rounds.
   - **Written-out sort:** a sort written as text is handled like 067b's `writtenPlan`.
3. Usage: the tool name is logged as `sort_material:<destinations>` (≤ 40 chars). Counts only, never values (FR-016).

## Request additions (browser → route)

- `sheets` is unchanged from 067b: catalogs only.
- The attachments route (`POST /api/events/[eventId]/copilot/attachments`) adds `blankedIds: number` to its reply.
- `blankedIds?: number` on the Copilot request gives the count of ID-like runs blanked in this turn's text. It is echoed into the payload for the card note and is never trusted for anything else.

## Browser behaviour

- `CopilotDrawer` shows `SortCard` under a message that has `sort`. The `ProposalCard`s for the same message show below it, as today.
- **Review, import groups:** `handOff(...)` stores the rows, then `router.push(<page>?import=copilot)`.
- **Review, proposal groups:** scrolls to the matching `ProposalCard` and focuses it.
- **Pages:** `useCopilotImport(eventId, destination)` gives the page the hand-off, and the page opens its `CsvImportModal` with `copilotRows`. `onImported` → `done()`; closing without importing → `cancel()`, and the group stays `to_review`.

**Pages that take a hand-off:**
- `SpeakersPageV2`
- `AgendaPageV2`
- `planner-people`
- `planner-logistics` (flights and hotels modals)
- `planner-vendors`
- `planner-tasks`
- `planner-checklist`
