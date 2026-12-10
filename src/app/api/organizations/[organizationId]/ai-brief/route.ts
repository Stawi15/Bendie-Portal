import { NextRequest, NextResponse } from 'next/server';
import { createChain, ProviderError, type ChatResult } from '@/lib/ai/provider';
import { recordUse } from '@/lib/ai/usage';
import { fail, limitCheck, noStore, orgGate } from '@/lib/ai/orgGate';
import { MAX_TEXT_CHARS, capText, checkDocumentFile } from '@/lib/ai/documentImport';
import { documentText, DocumentTextError } from '@/lib/ai/documentText';
import { briefPrompt, briefTool, parseBrief, type ModuleOption } from '@/lib/ai/eventBrief';
import { modulesForProducts, optionalModuleKeysForProducts } from '@/lib/eventModules';

/**
 * Feature 056 — the event builder: read a brief (typed text, or a PDF/DOCX/TXT file) into a
 * draft for Studio 2.0's New event sheet. POST multipart (file or text) → { draft, text,
 * documentName, truncated }. Same gate, limit and usage record as the other AI routes. Nothing
 * is created here (the organiser creates the event with the sheet) and nothing is stored.
 */
export const maxDuration = 90;

export async function POST(request: NextRequest, { params }: { params: Promise<{ organizationId: string }> }) {
  const { organizationId } = await params;
  const g = await orgGate(organizationId);
  if ('error' in g) return g.error;
  if (!g.enabled) return fail('copilot_off', 403);

  const form = await request.formData().catch(() => null);
  if (!form) return fail('bad_request', 400);
  const file = form.get('file');
  const pasted = form.get('text');

  let text: string;
  let truncated = false;
  let documentName = 'Your description';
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

  const base = { organization_id: organizationId, event_id: null, page: 'brief:new-event' };
  const limit = await limitCheck(g.client, organizationId, base, g.userId);
  if ('error' in limit) return limit.error;

  // Every optional module of both products; the sheet keeps only those of the chosen products.
  const modules: ModuleOption[] = modulesForProducts(['bendie', 'planner'])
    .filter((m) => !m.alwaysIncluded)
    .map((m) => ({ key: m.key, label: m.label, description: m.description, product: m.product }));
  const optionalKeys = optionalModuleKeysForProducts(['bendie', 'planner']);

  const started = Date.now();
  let res: ChatResult | null = null;
  try {
    // Briefs are long: Gemini first (Groq's free plan allows 1,000 output tokens a minute).
    res = await createChain({ lastResortAllowed: limit.lastResortAllowed, prefer: ['gemini'] }).chat(
      [
        { role: 'system', content: briefPrompt(modules.filter((m) => optionalKeys.includes(m.key))) },
        { role: 'user', content: `Brief "${documentName}":\n<<<BRIEF\n${text}\nBRIEF>>>` },
      ],
      [briefTool(modules.filter((m) => optionalKeys.includes(m.key)))],
      { requireTool: true, maxTokens: 2000 }
    );
    const call = res.message.tool_calls?.find((c) => c.function.name === 'return_event_draft');
    if (!call) throw new ProviderError('bad_response', 'No draft tool call');
    const draft = parseBrief(call.function.arguments, text, optionalKeys);
    await recordUse(g.client, {
      ...base,
      tools: [{ name: 'return_event_draft', ok: true }],
      provider: res.provider,
      model: res.model,
      tokens_in: res.usage.prompt,
      tokens_out: res.usage.completion,
      ms: Date.now() - started,
      outcome: 'answered',
    });
    return NextResponse.json({ draft, text, documentName, truncated }, noStore);
  } catch (err) {
    const kind = err instanceof ProviderError ? err.kind : err instanceof Error && err.message === 'malformed' ? 'bad_response' : 'unavailable';
    console.error('ai-brief: failed', kind);
    await recordUse(g.client, {
      ...base,
      tools: [{ name: 'return_event_draft', ok: false }],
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
