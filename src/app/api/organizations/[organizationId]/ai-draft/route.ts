import { NextRequest, NextResponse } from 'next/server';
import { createChain, ProviderError, type ChatMessage, type ChatResult } from '@/lib/ai/provider';
import { recordUse } from '@/lib/ai/usage';
import { getCallerClient } from '@/lib/readiness/server';
import { fail, limitCheck, noStore, orgGate } from '@/lib/ai/orgGate';
import { capText, extractionTool, parseExtraction, type ImportColumn } from '@/lib/ai/documentImport';
import { checkAgendaDraft, draftPrompt, dropExisting, groundingText, localDays, toLocalParts, type ExistingSession } from '@/lib/ai/agendaDraft';
import { checkRunOfShowDraft, dropExistingProduction, rosDraftPrompt, rosGroundingText, type ExistingProduction, type ProgrammeItem } from '@/lib/ai/runOfShowDraft';
import { listAgenda } from '@/lib/agenda';
import { isValidTimeZone } from '@/lib/eventTimeZone';
import { resolvePlannerEventAccess } from '@/lib/plannerModuleAccess';
import { resolveProductionCapability, listSessions } from '@/lib/plannerProduction';
import { listAgendaItems } from '@/lib/plannerAgenda';

/**
 * Feature 057 — "Draft with Copilot" in import windows (Studio 2.0, Copilot on).
 *   kind 'agenda' (057a): the attendee app's agenda, grounded on the event's days, speakers,
 *     rooms and existing sessions (caller's rights).
 *   kind 'production' (057b): the Planner run of show, grounded on the event's Planner programme
 *     and existing production rows (same Planner access checks as the Planner pages; the caller
 *     must be able to manage production).
 * POST JSON { kind, eventId, instructions, brief?, tz?, columns, example } →
 * { headers, rows, warnings, repaired, droppedExisting, documentName }. A deterministic checker
 * runs on the draft; the model gets one repair round; what's left comes back as warnings.
 * Nothing is saved: the rows go to the import window's preview.
 */
export const maxDuration = 120;

const MAX_INSTRUCTIONS = 4000;

type Plan = {
  page: string;
  eventId: string;
  system: string;
  user: string;
  check: (rows: Record<string, string>[]) => string[];
  drop: (rows: Record<string, string>[]) => { rows: Record<string, string>[]; dropped: number };
};

export async function POST(request: NextRequest, { params }: { params: Promise<{ organizationId: string }> }) {
  const { organizationId } = await params;
  const g = await orgGate(organizationId);
  if ('error' in g) return g.error;
  if (!g.enabled) return fail('copilot_off', 403);

  const body = (await request.json().catch(() => null)) as {
    kind?: unknown; eventId?: unknown; instructions?: unknown; brief?: unknown; tz?: unknown; columns?: unknown; example?: unknown;
  } | null;
  if (!body || (body.kind !== 'agenda' && body.kind !== 'production') || typeof body.eventId !== 'string' || typeof body.instructions !== 'string') return fail('bad_request', 400);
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

  // The event, in this organisation, visible to the caller.
  const { data: event } = await g.client.from('events').select('id,name,organization_id,starts_at,ends_at,timezone').eq('id', body.eventId).maybeSingle();
  const ev = event as { id: string; name: string; organization_id: string; starts_at: string | null; ends_at: string | null; timezone: string | null } | null;
  if (!ev || ev.organization_id !== organizationId) return fail('event_not_found', 404);

  const plan = body.kind === 'agenda' ? await agendaPlan(g.client, ev, body, instructions) : await productionPlan(ev, instructions);
  if ('error' in plan) return plan.error;

  const limit = await limitCheck(g.client, organizationId, { organization_id: organizationId, event_id: ev.id, page: plan.page }, g.userId);
  if ('error' in limit) return limit.error;
  return runDraft(g.client, organizationId, plan, columns, example, limit.lastResortAllowed);
}

type Client = Awaited<ReturnType<typeof getCallerClient>>;
type Ev = { id: string; name: string; starts_at: string | null; ends_at: string | null; timezone: string | null };

/** 057a — grounding for the attendee app's agenda. */
async function agendaPlan(client: Client, ev: Ev, body: { brief?: unknown; tz?: unknown }, instructions: string): Promise<Plan | { error: NextResponse }> {
  if (!ev.starts_at) return { error: fail('needs_event_dates', 422) };
  const brief = typeof body.brief === 'string' && body.brief.trim() ? capText(body.brief).text : null;
  // The agenda import reads times in the browser's time zone, so the draft uses it too.
  const tz = typeof body.tz === 'string' && isValidTimeZone(body.tz) ? body.tz : ev.timezone && isValidTimeZone(ev.timezone) ? ev.timezone : 'UTC';
  const days = localDays(ev.starts_at, ev.ends_at, tz);
  const data = await listAgenda(client, ev.id);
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
  return {
    page: 'draft:agenda',
    eventId: ev.id,
    system: draftPrompt(),
    user: groundingText({ eventName: ev.name, timeZone: tz, days, speakers, rooms, existing, instructions, brief }),
    check: (rows) => checkAgendaDraft(rows, { days, speakers, existing }),
    drop: (rows) => dropExisting(rows, existing),
  };
}

/** 057b — grounding for the Planner run of show (Planner access checks as the Planner pages). */
async function productionPlan(ev: Ev, instructions: string): Promise<Plan | { error: NextResponse }> {
  const access = await resolvePlannerEventAccess(ev.id, 'ai-draft');
  if (access.kind === 'error') return { error: fail(access.error, access.httpStatus) };
  if (access.kind === 'phase' || !access.plannerProfileId) return { error: fail('planner_unavailable', 409) };
  const cap = await resolveProductionCapability(access.plannerEventId, access.plannerProfileId).catch(() => null);
  if (!cap?.canManage) return { error: fail('forbidden', 403) };
  const [items, sessions] = await Promise.all([listAgendaItems(access.plannerEventId), listSessions(access.plannerEventId)]);
  const programme: ProgrammeItem[] = items
    .filter((i) => i.date)
    .map((i) => ({
      title: i.title,
      date: i.date ?? '',
      startTime: (i.startTime ?? '').slice(0, 5),
      endTime: (i.endTime ?? '').slice(0, 5),
      roomName: i.roomName ?? '',
      trackName: i.trackName ?? '',
      speakers: i.speakers ?? '',
      itemType: i.itemType ?? '',
    }))
    .slice(0, 200);
  if (!programme.length) return { error: fail('needs_programme', 422) };
  const existing: ExistingProduction[] = sessions
    .filter((s) => s.sessionTitle && s.sessionDate)
    .map((s) => ({ sessionTitle: s.sessionTitle ?? '', sessionDate: s.sessionDate ?? '', startTime: (s.startTime ?? '').slice(0, 5) }));
  return {
    page: 'draft:production',
    eventId: ev.id,
    system: rosDraftPrompt(),
    user: rosGroundingText({ eventName: ev.name, programme, existing, instructions }),
    check: (rows) => checkRunOfShowDraft(rows, { programme, existing }),
    drop: (rows) => dropExistingProduction(rows, existing),
  };
}

async function runDraft(
  client: Client,
  organizationId: string,
  plan: Plan,
  columns: ImportColumn[],
  example: Record<string, string> | undefined,
  lastResortAllowed: boolean
) {
  const base = { organization_id: organizationId, event_id: plan.eventId, page: plan.page };
  const started = Date.now();
  const usage = { prompt: 0, completion: 0 };
  let last: ChatResult | null = null;
  let droppedExisting = 0;
  const tool = extractionTool(columns, example);
  try {
    const chain = createChain({ lastResortAllowed, prefer: ['gemini'] });
    const messages: ChatMessage[] = [
      { role: 'system', content: plan.system },
      { role: 'user', content: plan.user },
    ];
    const ask = async () => {
      const res = await chain.chat(messages, [tool], { requireTool: true, maxTokens: 8000 });
      usage.prompt += res.usage.prompt;
      usage.completion += res.usage.completion;
      last = res;
      const call = res.message.tool_calls?.find((c) => c.function.name === 'return_rows');
      if (!call) throw new ProviderError('bad_response', 'No rows tool call');
      // Rows that repeat what the event already has are dropped (the model sometimes copies them).
      const parsed = parseExtraction(call.function.arguments, columns);
      const kept = plan.drop(parsed.rows.map((r) => r.values));
      droppedExisting = kept.dropped;
      return { call, out: { ...parsed, rows: parsed.rows.filter((r) => kept.rows.includes(r.values)) } };
    };

    let { call, out } = await ask();
    let warnings = plan.check(out.rows.map((r) => r.values));
    let repaired = false;
    if (warnings.length && out.rows.length) {
      // One repair round with the checker's messages (doc 30).
      messages.push({ role: 'assistant', content: null, tool_calls: [call as never] });
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify({ problems: warnings }) });
      messages.push({
        role: 'user',
        content:
          'The checker found the problems above. Fix them by changing only your new rows: keep every session the instructions ask for and move it to another room or time instead of removing it; leave out only people who are not in the lists you were given; add nothing the instructions did not ask for except breaks or missing rows the checker names. Return all your new rows again with return_rows. Never include the existing ones.',
      });
      try {
        const second = await ask();
        if (second.out.rows.length) {
          ({ call, out } = second);
          warnings = plan.check(out.rows.map((r) => r.values));
          repaired = true;
        }
      } catch {
        /* keep the first draft and its warnings */
      }
    }

    const res = last as ChatResult | null;
    await recordUse(client, {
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
    await recordUse(client, {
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
