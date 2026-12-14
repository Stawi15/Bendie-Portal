# Data model: 067b Copilot analysis

No database changes. Everything below lives in memory (server request or browser), and nothing is saved.

## AnalysisPlan (from the model; checked on both sides)

```ts
type SourceRef =
  | { kind: 'sheet'; name: string; tab?: string }          // an attached sheet in this conversation
  | { kind: 'list'; list: ListKey };                      // an event list from the catalog

type ListKey = 'participants' | 'flights' | 'hotels' | 'transport' | 'vendors' | 'tasks' | 'sessions' | 'speakers';

type FilterTest = 'equals' | 'contains' | 'empty' | 'not_empty' | 'before' | 'after' | 'between' | 'gt' | 'lt';

type Step =
  | { op: 'filter'; column: string; test: FilterTest; value?: string | number | boolean; value2?: string | number }
  | { op: 'group_count'; column: string }
  | { op: 'count' }
  | { op: 'duplicates'; column: string }
  | { op: 'sort'; column: string; dir: 'asc' | 'desc' }
  | { op: 'limit'; n: number }                                         // 1–5,000
  | { op: 'compare'; with: SourceRef; on: { email?: [string, string]; name?: [string, string] };
      keep: 'only_in_source' | 'only_in_other' | 'matched' | 'unclear' };

type AnalysisPlan = { source: SourceRef; steps: Step[] };                // 1–8 steps, at most 1 compare
```

**Check rules** (`checkPlan(plan, catalog)` → `{ ok: true, plan } | { ok: false, reason }`):

- The shape is exact; unknown keys are dropped; strings are cleaned (067a `cleanString`) and ≤ 120 characters.
- `source` and `compare.with` must be in the catalog; a sheet must be one shared in this conversation.
- Every column must exist in its source's catalog, with the right type for the test: dates for `before/after/between`, numbers for `gt/lt`, any for the rest. Sensitive and unticked columns are absent from the catalog, so they fail as "not available".
- `compare.on` columns: `email` pairs must be email-typed or named like email; `name` pairs text. At least one of `email` or `name`.
- `group_count`, `duplicates`, `count` and `compare` are terminal (only `sort` / `limit` may follow).
- Reasons are plain sentences the model can act on ("Column 'Passport No' isn't available: sensitive columns can't be used.").

## AnalysisCatalog (what the model sees)

```ts
type CatalogField = { name: string; type: 'text' | 'number' | 'date' | 'email' | 'phone' | 'yesno' };
type CatalogSource =
  | { kind: 'sheet'; name: string; tab: string; rows: number; fields: CatalogField[];   // ticked, non-sensitive only
      withheld: { sensitive: string[]; unticked: string[] } }                           // names only, never usable
  | { kind: 'list'; list: ListKey; label: string; fields: CatalogField[]; rowKey: string; withheld?: string[] };
```

Fixed list fields (`src/lib/ai/analysis/catalog.ts`). Sensitive fields are never listed and are removed when rows are built:

| List | Fields |
|---|---|
| participants | fullName, title, email, phone, hasFlight, hasHotel, hasTransport, addedAt |
| flights | passengerName, flightType, flightCode, region, flightDate, departureTime, arrivalTime, stops, confirmed |
| hotels | passengerName, country, hotelName, roomNumber, roomingLabel, accommodationRequired, checkInDate, checkOutDate, nightsCount |
| transport | passengerName, movementName, movementDate, route, vehicleType, vehicleNo, vehicleCapacity, vehicleOccupancy, boarded |
| vendors | category, description, quantityText, unit, packed, loaded, onSite |
| tasks | taskCode, task, category, status, priority, dueDate, assignee, overdue |
| sessions | title, startsAt, endsAt, location, blockType, audience, speakerCount |
| speakers | fullName, jobTitle, organisation, hasBio, hasPhoto, sessionCount |

(Participants: passport, dietaryRequirements and gender are excluded. Notes/remarks fields are excluded: free text adds injection surface and no planned question needs them.)

## AnalysisRow and AnalysisResult (browser only)

```ts
type Cell = string | number | boolean | null;
type AnalysisRow = { id: string; cells: Record<string, Cell> };   // id: record id (lists) or sheet row number

type AnalysisResult =
  | { kind: 'rows'; total: number; columns: string[]; rows: AnalysisRow[] }
  | { kind: 'groups'; total: number; column: string; groups: { label: string; count: number }[] }
  | { kind: 'count'; total: number }
  | { kind: 'compare'; keep: string; total: number; byEmail: number; byName: number; columns: string[]; rows: AnalysisRow[] };
```

- `runPlan(plan, sources)` is pure: given rows per source, returns a result. Dates are parsed with the same readers as 067a type detection; unreadable dates are counted under "date not readable" and excluded from date tests.
- `describePlan(plan)` → plain words ("Participants where Has hotel is No, counted"), shown under "How this was counted".
- `figuresSentence(result)` → "12 of 300 rows match.", "5 groups.", "None.".

## Selection for "Show these" (browser only)

`sessionStorage["copilot-selection:<eventId>:<list>"] = JSON.stringify({ ids: string[], at: ISO })`, at most 5,000 ids, read once by the target page when opened with `?show=copilot`, and cleared by "Clear".

## Usage record (existing table, no migration)

`ai_action_log.tools` gains entries like `{ name: 'plan_analysis:participants:filter,count', ok: true }` (≤ 40 characters).
