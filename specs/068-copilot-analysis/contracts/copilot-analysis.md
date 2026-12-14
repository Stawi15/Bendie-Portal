# Contracts: 067b

## POST /api/events/[eventId]/copilot (extended again)

Request gains:

- `sheets?: { name: string; tab: string; rows: number; fields: { name: string; type: ColumnType }[]; withheld: { sensitive: string[]; unticked: string[] } }[]`: the catalog of sheets attached earlier in this conversation (≤ 3, ≤ 100 fields each, names ≤ 80 characters; no samples, no rows). Checked like 067a attachments; invalid → 400 `invalid_attachments`.

Response (`CopilotReply`) gains:

- `analysis?: { plan: AnalysisPlan; intro: string }`: present when the model's plan passed the check. The turn ends there; `reply` equals `intro`, and `links` is empty.

Unchanged: per-person limits (one question = one request), 429 `copilot_user_limit`, 503 `copilot_unavailable`, `invalid_attachments`.

## Copilot tool: `plan_analysis` (model-facing)

```json
{
  "name": "plan_analysis",
  "description": "Answer a question that needs counting, filtering, grouping, duplicates, missing values or comparing, over an attached sheet or the event's lists. You only plan: the organiser's browser runs the plan on the full data and shows the figures. Never state figures yourself.",
  "parameters": {
    "intro": "string, 1–2 sentences saying what will be shown, no numbers",
    "plan": "AnalysisPlan (data-model.md)"
  }
}
```

The tool result on failure: `{ "error": "<plain reason>" }` (the model may correct and retry within the turn). The catalog (lists available for this event, sheets in this conversation, field names and types) is appended to the system prompt when the tool is offered.

## Existing GET routes reused by the browser runner (no change)

| List | Route |
|---|---|
| participants | `GET /api/events/[eventId]/planner-people` (+ flights, hotels, movements for `hasFlight/hasHotel/hasTransport`) |
| flights | `GET /api/events/[eventId]/planner-logistics/flights` |
| hotels | `GET /api/events/[eventId]/planner-logistics/hotels` |
| transport | `GET /api/events/[eventId]/planner-logistics/ground-transport/movements` |
| vendors | `GET /api/events/[eventId]/planner-vendors` |
| tasks | `GET /api/events/[eventId]/planner-tasks` |
| sessions, speakers | the browser Supabase client (RLS), same selects as `src/lib/readiness/load.ts` |

401/403/404 from a route → the answer says "You can't see <list> for this event" (US2/AC2).

## Page address for "Show these"

`/portal/events/[eventId]/<page>?show=copilot` reads `sessionStorage["copilot-selection:<eventId>:<list>"]` once. Pages: `planner-people`, `planner-tasks`, `planner-vendors`, `planner-logistics?view=flights|hotels`, `facilitators`.
