import { NextRequest, NextResponse } from 'next/server';
import { getCallerClient } from '@/lib/readiness/server';
import { aiConfig, copilotConfigured } from '@/lib/ai/config';
import { createChain, ProviderError, type ChatResult } from '@/lib/ai/provider';
import { orgCopilotOn, orgUsage, recordUse } from '@/lib/ai/usage';
import {
  MAX_TEXT_CHARS,
  capText,
  checkDocumentFile,
  extractionPrompt,
  extractionTool,
  parseExtraction,
  verifyRows,
  type ImportColumn,
} from '@/lib/ai/documentImport';
import { documentText, DocumentTextError } from '@/lib/ai/documentText';

/**
 * Feature 055 — read a document into an import screen's columns (Studio 2.0, Copilot on).
 * GET  → { enabled } for this organisation.
 * POST multipart: file (.pdf/.docx/.txt ≤ 10 MB) or text; columns (JSON [{key,label,required}]);
 *      example (JSON row); itemLabel; screen; eventId (optional, for the usage record) → { headers, rows, sources, unverified, notImported,
 *      truncated, cutRows, documentName }.
 * Runs as the signed-in person. Same gate, limit and usage record as the Copilot (054). The file
 * and its text are not stored.
 */
export const maxDuration = 90;

const noStore = { headers: { 'Cache-Control': 'no-store' } };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, ...noStore });

async function gate(organizationId: string) {
  const client = await getCallerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return { error: fail('not_authenticated', 401) };
  let enabled = false;
  if (copilotConfigured()) {
    try {
      enabled = await orgCopilotOn(client, organizationId);
    } catch {
      enabled = false;
    }
  }
  return { client, enabled };
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ organizationId: string }> }) {
  const { organizationId } = await params;
  const g = await gate(organizationId);
  if ('error' in g) return g.error;
  return NextResponse.json({ enabled: g.enabled }, noStore);
}

function parseColumns(raw: FormDataEntryValue | null): ImportColumn[] | null {
  if (typeof raw !== 'string') return null;
  try {
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr) || !arr.length || arr.length > 40) return null;
    const cols = arr
      .filter((c): c is { key: string; label: string; required?: boolean } => !!c && typeof c.key === 'string' && typeof c.label === 'string')
      .map((c) => ({ key: c.key.slice(0, 60), label: c.label.slice(0, 80), required: c.required === true }));
    return cols.length === arr.length ? cols : null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ organizationId: string }> }) {
  const { organizationId } = await params;
  const g = await gate(organizationId);
  if ('error' in g) return g.error;
  if (!g.enabled) return fail('copilot_off', 403);

  const form = await request.formData().catch(() => null);
  if (!form) return fail('bad_request', 400);
  const columns = parseColumns(form.get('columns'));
  if (!columns) return fail('bad_request', 400);
  let example: Record<string, string> | undefined;
  try {
    const e = JSON.parse(String(form.get('example') ?? 'null')) as unknown;
    if (e && typeof e === 'object') example = Object.fromEntries(Object.entries(e as Record<string, unknown>).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 120)]));
  } catch {
    example = undefined;
  }
  const itemLabel = String(form.get('itemLabel') ?? 'items').slice(0, 40);
  const screen = String(form.get('screen') ?? 'import').replace(/[^a-z0-9 -]/gi, '').slice(0, 50);
  const file = form.get('file');
  const pasted = form.get('text');

  // The document's text (nothing is stored).
  let text: string;
  let truncated = false;
  let documentName = 'Pasted text';
  if (file instanceof File) {
    documentName = file.name.slice(0, 120);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = checkDocumentFile(file.name, file.size, bytes.slice(0, 4096));
    if (!check.ok) return fail(check.reason, 400);
    try {
      ({ text, truncated } = await documentText(check.kind, bytes));
    } catch (err) {
      return fail(err instanceof DocumentTextError ? err.reason : 'bad_file', 400);
    }
  } else if (typeof pasted === 'string' && pasted.trim()) {
    if (pasted.length > MAX_TEXT_CHARS * 2) return fail('too_large', 400);
    ({ text, truncated } = capText(pasted));
  } else {
    return fail('bad_request', 400);
  }

  // Limits first (fail closed), as for the Copilot.
  const cfg = aiConfig();
  const rawEventId = String(form.get('eventId') ?? '');
  const eventId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawEventId) ? rawEventId : null;
  const base = { organization_id: organizationId, event_id: eventId, page: `import:${screen}`.slice(0, 60) };
  let lastResortAllowed = false;
  try {
    const usage = await orgUsage(g.client, organizationId);
    if (usage.tokens >= cfg.monthlyTokenLimit) {
      await recordUse(g.client, { ...base, tools: [], provider: null, model: null, tokens_in: 0, tokens_out: 0, ms: 0, outcome: 'limit' });
      return fail('copilot_limit', 429);
    }
    lastResortAllowed = usage.openaiToday < cfg.lastResortDailyTokens;
  } catch {
    return fail('copilot_unavailable', 503);
  }

  const started = Date.now();
  let res: ChatResult | null = null;
  try {
    // Document reading needs long answers: Gemini first (Groq's free plan allows 1,000 output tokens a minute).
    const chain = createChain({ lastResortAllowed, prefer: ['gemini'] });
    res = await chain.chat(
      [
        { role: 'system', content: extractionPrompt(itemLabel, columns, example) },
        { role: 'user', content: `Document "${documentName}":\n<<<DOCUMENT\n${text}\nDOCUMENT>>>` },
      ],
      [extractionTool(columns, example)],
      { requireTool: true, maxTokens: 8000 }
    );
    const call = res.message.tool_calls?.find((c) => c.function.name === 'return_rows');
    if (!call) throw new ProviderError('bad_response', 'No rows tool call');
    const out = parseExtraction(call.function.arguments, columns);
    await recordUse(g.client, {
      ...base,
      tools: [{ name: 'return_rows', ok: true }],
      provider: res.provider,
      model: res.model,
      tokens_in: res.usage.prompt,
      tokens_out: res.usage.completion,
      ms: Date.now() - started,
      outcome: 'answered',
    });
    if (!out.rows.length) return NextResponse.json({ error: 'nothing_found', notImported: out.notImported }, { status: 422, ...noStore });
    return NextResponse.json(
      {
        headers: columns.map((c) => c.key).filter((k) => out.rows.some((r) => r.values[k])),
        rows: out.rows.map((r) => r.values),
        sources: out.rows.map((r) => r.source),
        unverified: verifyRows(text, out.rows),
        notImported: out.notImported,
        truncated,
        cutRows: out.cutRows,
        documentName,
      },
      noStore
    );
  } catch (err) {
    const kind = err instanceof ProviderError ? err.kind : err instanceof Error && err.message === 'malformed' ? 'bad_response' : 'unavailable';
    console.error('ai-import: failed', kind);
    await recordUse(g.client, {
      ...base,
      tools: [{ name: 'return_rows', ok: false }],
      provider: res?.provider ?? null,
      model: res?.model ?? null,
      tokens_in: res?.usage.prompt ?? 0,
      tokens_out: res?.usage.completion ?? 0,
      ms: Date.now() - started,
      outcome: kind === 'bad_response' ? 'failed' : 'unavailable',
    });
    return fail(kind === 'rate_limited' ? 'copilot_busy' : 'copilot_unavailable', kind === 'rate_limited' ? 429 : 503);
  }
}
