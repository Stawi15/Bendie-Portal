import { NextRequest, NextResponse } from 'next/server';
import { createChain, ProviderError, type ChatMessage, type ChatResult } from '@/lib/ai/provider';
import { recordUse } from '@/lib/ai/usage';
import { fail, limitCheck, noStore, orgGate } from '@/lib/ai/orgGate';
import { capText, extractionTool, parseExtraction, type ImportColumn } from '@/lib/ai/documentImport';
import { checkAgendaDraft, draftPrompt, dropExisting, groundingText, localDays, toLocalParts, type ExistingSession } from '@/lib/ai/agendaDraft';
import { listAgenda } from '@/lib/agenda';
import { isValidTimeZone } from '@/lib/eventTimeZone';

/**
 * Feature 057a — "Draft with Copilot" for the Agenda import window (Studio 2.0, Copilot on).
 * POST JSON { kind: 'agenda', eventId, instructions, brief?, tz, columns, example } →
 * { headers, rows, warnings, documentName }. The event's days, speakers, rooms and existing
 * sessions are loaded here with the caller's own rights (never taken from the browser). A
 * deterministic checker runs on the draft; the model gets one repair round; what's left comes
 * back as warnings. Nothing is saved: the rows go to the import window's preview.
 */
export const maxDuration = 120;

const MAX_INSTRUCTIONS = 4000;

export async function POST(request: NextRequest, { params }: { params: Promise<{ organizationId: string }> }) {
  const { organizationId } = await params;
  const g = await orgGate(organizationId);
  if ('error' in g) return g.error;
  if (!g.enabled) return fail('copilot_off', 403);

  const body = (await request.json().catch(() => null)) as {
    kind?: unknown; eventId?: unknown; instructions?: unknown; brief?: unknown; tz?: unknown; columns?: unknown; example?: unknown;
  } | null;
  if (!body || body.kind !== 'agenda' || typeof body.eventId !== 'string' || typeof body.instructions !== 'string') return fail('bad_request', 400);
  const instructions = body.instructions.trim().slice(0, MAX_INSTRUCTIONS);
  if (!instructions) return fail('bad_request', 400);
  const columns = (Array.isArray(body.columns) ? body.columns : [])
    .filter((c): c is ImportColumn => !!c && typeof c.key === 'string' && typeof c.label === 'string')
    .slice(0, 40);
  if (!columns.length) return fail('bad_request', 400);
  const example =
    body.example && typeof body.example === 'object'
      ? Object.fromEntries(Object.entries(body.example as Record<string, unknown>).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 120)]))
      : undefined;
  const brief = typeof body.brief === 'string' && body.brief.trim() ? capText(body.brief).text : null;

  // The event, in this organisation, visible to the caller.
  const { data: event } = await g.client.from('events').select('id,name,organization_id,starts_at,ends_at,timezone').eq('id', body.eventId).maybeSingle();
  const ev = event as { id: string; name: string; organization_id: string; starts_at: string | null; ends_at: string | null; timezone: string | null } | null;
  if (!ev || ev.organization_id !== organizationId) return fail('event_not_found', 404);
  if (!ev.starts_at) return fail('needs_event_dates', 422);
  // The agenda import reads times in the browser's time zone, so the draft uses it too.
  const tz = typeof body.tz === 'string' && isValidTimeZone(body.tz) ? body.tz : ev.timezone && isValidTimeZone(ev.timezone) ? ev.timezone : 'UTC';
  const days = localDays(ev.starts_at, ev.ends_at, tz);

  const data = await listAgenda(g.client, ev.id);
  const nameById = new Map(data.speakers.map((s) => [s.id, s.full_name]));
  const speakers = data.speakers.map((s) => s.full_name).filter((n): n is string => !!n);
  const existing: ExistingSession[] = data.sessions
    .map((s) => {
      const a = s.starts_at ? toLocalParts(s.starts_at, tz) : null;
      const b = s.ends_at ? toLocalParts(s.ends_at, tz) : null;
      if (!a || !b) return null;
      const links = ((s as unknown as { agenda_session_speakers?: { facilitator_id: string }[] }).agenda_session_speakers ?? []) as { facilitator_id: string }[];
      return {
        title: s.title,
        start: `${a.date} ${a.time}`,
        end: `${b.date} ${b.time}`,
        location: s.location ?? '',
        speakers: links.map((l) => nameById.get(l.facilitator_id)).filter((n): n is string => !!n),
        blockType: s.block_type ?? 'session',
      };
    })
    .filter((x): x is ExistingSession => !!x)
    .slice(0, 200);
  const rooms = [...new Set(existing.map((x) => x.location.trim()).filter(Boolean))].slice(0, 40);

  const base = { organization_id: organizationId, event_id: ev.id, page: 'draft:agenda' };
  const limit = await limitCheck(g.client, organizationId, base);
  if ('error' in limit) return limit.error;

  const started = Date.now();
  const usage = { prompt: 0, completion: 0 };
  let last: ChatResult | null = null;
  const tool = extractionTool(columns, example);
  let droppedExisting = 0;
  try {
    const chain = createChain({ lastResortAllowed: limit.lastResortAllowed, prefer: ['gemini'] });
    const messages: ChatMessage[] = [
      { role: 'system', content: draftPrompt() },
      { role: 'user', content: groundingText({ eventName: ev.name, timeZone: tz, days, speakers, rooms, existing, instructions, brief }) },
    ];
    const ask = async () => {
      const res = await chain.chat(messages, [tool], { requireTool: true, maxTokens: 8000 });
      usage.prompt += res.usage.prompt;
      usage.completion += res.usage.completion;
      last = res;
      const call = res.message.tool_calls?.find((c) => c.function.name === 'return_rows');
      if (!call) throw new ProviderError('bad_response', 'No rows tool call');
      // Rows that repeat an existing session are dropped (the model sometimes copies them).
      const parsed = parseExtraction(call.function.arguments, columns);
      const kept = dropExisting(parsed.rows.map((r) => r.values), existing);
      droppedExisting = kept.dropped;
      return { call, out: { ...parsed, rows: parsed.rows.filter((r) => kept.rows.includes(r.values)) } };
    };

    let { call, out } = await ask();
    let warnings = checkAgendaDraft(out.rows.map((r) => r.values), { days, speakers, existing });
    let repaired = false;
    if (warnings.length && out.rows.length) {
      // One repair round with the checker's messages (doc 30).
      messages.push({ role: 'assistant', content: null, tool_calls: [call as never] });
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify({ problems: warnings }) });
      messages.push({
        role: 'user',
        content:
          'The checker found the problems above. Fix them by changing only your new rows: keep every session the instructions ask for and move it to another room or time instead of removing it; leave out only speakers who are not on the Speakers list; add nothing the instructions did not ask for except breaks. Return all your new rows again with return_rows. Never include the existing sessions.',
      });
      try {
        const second = await ask();
        if (second.out.rows.length) {
          ({ call, out } = second);
          warnings = checkAgendaDraft(out.rows.map((r) => r.values), { days, speakers, existing });
          repaired = true;
        }
      } catch {
        /* keep the first draft and its warnings */
      }
    }

    const res = last as ChatResult | null;
    await recordUse(g.client, {
      ...base,
      tools: [{ name: 'return_rows', ok: true }, ...(repaired ? [{ name: 'repair', ok: true }] : [])],
      provider: res?.provider ?? null,
      model: res?.model ?? null,
      tokens_in: usage.prompt,
      tokens_out: usage.completion,
      ms: Date.now() - started,
      outcome: 'answered',
    });
    if (!out.rows.length) return fail('nothing_found', 422);
    return NextResponse.json(
      {
        headers: columns.map((c) => c.key).filter((k) => out.rows.some((r) => r.values[k])),
        rows: out.rows.map((r) => r.values),
        warnings,
        repaired,
        droppedExisting,
        documentName: 'Copilot draft',
      },
      noStore
    );
  } catch (err) {
    const kind = err instanceof ProviderError ? err.kind : err instanceof Error && err.message === 'malformed' ? 'bad_response' : 'unavailable';
    console.error('ai-draft: failed', kind);
    const res = last as ChatResult | null;
    await recordUse(g.client, {
      ...base,
      tools: [{ name: 'return_rows', ok: false }],
      provider: res?.provider ?? null,
      model: res?.model ?? null,
      tokens_in: usage.prompt,
      tokens_out: usage.completion,
      ms: Date.now() - started,
      outcome: kind === 'bad_response' ? 'failed' : 'unavailable',
    });
    return fail(kind === 'rate_limited' ? 'copilot_busy' : 'copilot_unavailable', kind === 'rate_limited' ? 429 : 503);
  }
}
