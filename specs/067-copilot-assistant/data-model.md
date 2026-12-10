# Data model: 067a

## Browser / message payload (never stored)

```ts
type Finding = { kind: 'instruction' | 'hidden' | 'formula'; where: string };          // e.g. "page 3", "line 12", "Guests!B7"

type DocumentAttachment = {
  type: 'document';
  name: string;                 // ≤ 120 chars
  kind: 'pdf' | 'docx' | 'txt' | 'paste';
  text: string;                 // cleaned, injection lines removed; total across documents ≤ 60,000 chars
  truncated: boolean;
  pages?: number;
  findings: Finding[];          // ≤ 50, locations only
};

type ColumnSummary = {
  heading: string;              // ≤ 80 chars
  type: 'text' | 'number' | 'date' | 'email' | 'phone' | 'yesno';
  empty: number;
  samples: string[];            // ≤ 3, masked, each ≤ 40 chars
};

type SheetAttachment = {
  type: 'sheet';
  name: string; tab: string;
  rows: number;
  columns: ColumnSummary[];     // ticked, non-sensitive only; ≤ 100
  withheld: { sensitive: string[]; unticked: string[] };   // headings only
  findings: Finding[];
};
```

Column decision (browser state only): `shared | unticked | sensitive` per heading; `sensitive` can't change.

## Database (migration `copilot_attachments_limits.sql`)

- `ai_action_log.attachments jsonb NOT NULL DEFAULT '{}'` with a check that it's an object ≤ 200 bytes; content: `{ documents, sheets, pasted, findings }` integers only.
- Index `ai_action_log_user_created (user_id, created_at)`.
- `public.ai_user_usage(p_since timestamptz, p_day_start timestamptz) returns jsonb` — SECURITY INVOKER, STABLE: `{ recent: count(*) where user_id = auth.uid() and created_at >= p_since and outcome <> 'limit', today: … >= p_day_start }`. Execute to `authenticated`.
- RLS unchanged (insert self; select own or platform admin).
