import { NextRequest, NextResponse } from 'next/server';
import { getCallerClient } from '@/lib/readiness/server';
import { aiConfig, copilotConfigured } from '@/lib/ai/config';
import { answer, ProviderError, type AnswerMeta } from '@/lib/ai/orchestrator';
import { createChain } from '@/lib/ai/provider';
import { orgCopilotOn, orgUsage, recordUse } from '@/lib/ai/usage';
import { canEditEventSettings } from '@/lib/setup/eventRights';
import type { CopilotMessage } from '@/lib/ai/shared';

/**
 * Feature 036 — the Copilot (read and draft only).
 * GET  → { enabled } for this event.
 * POST { messages, page } → { reply, isDraft, links, tools }.
 * Runs as the signed-in person; the event must be visible to them.
 *
 * Feature 054: enabled = global switch (AI_ENABLED) + a provider key + the organisation's
 * Copilot switch (organization_ai). Before calling a provider: the organisation's monthly
 * token limit (refused with 429 copilot_limit) and the last-resort provider's daily allowance.
 * If usage can't be read, the Copilot fails closed. One usage record per question.
 */

async function context(eventId: string) {
  const client = await getCallerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: 'not_authenticated' }, { status: 401 }) };
  const { data: event } = await client.from('events').select('id,organization_id').eq('id', eventId).maybeSingle();
  if (!event) return { error: NextResponse.json({ error: 'event_not_found' }, { status: 404 }) };
  const organizationId = (event as { organization_id: string | null }).organization_id;
  let enabled = false;
  if (organizationId && copilotConfigured()) {
    try {
      enabled = await orgCopilotOn(client, organizationId);
    } catch {
      enabled = false; // can't read the switch: off
    }
  }
  return { client, organizationId, enabled };
}

const noStore = { headers: { 'Cache-Control': 'no-store' } };

export async function GET(_request: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await context(eventId);
  if ('error' in ctx) return ctx.error;
  return NextResponse.json({ enabled: ctx.enabled }, noStore);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await context(eventId);
  if ('error' in ctx) return ctx.error;
  if (!ctx.enabled || !ctx.organizationId) return NextResponse.json({ error: 'copilot_off' }, { status: 403 });
  const organizationId = ctx.organizationId;

  const body = (await request.json().catch(() => null)) as { messages?: unknown; page?: unknown } | null;
  const raw = Array.isArray(body?.messages) ? body.messages : null;
  const valid =
    raw &&
    raw.length > 0 &&
    raw.length <= 30 &&
    raw.every(
      (m) =>
        m && typeof m === 'object' && ((m as CopilotMessage).role === 'user' || (m as CopilotMessage).role === 'assistant') &&
        typeof (m as CopilotMessage).content === 'string' && (m as CopilotMessage).content.length <= 4000
    ) &&
    (raw[raw.length - 1] as CopilotMessage).role === 'user';
  if (!valid) return NextResponse.json({ error: 'invalid_messages' }, { status: 400 });
  const page = typeof body?.page === 'string' ? body.page.slice(0, 60) : null;

  const base = { organization_id: organizationId, event_id: eventId, page };
  const cfg = aiConfig();

  // Limits first: fail closed if usage can't be read.
  let lastResortAllowed = false;
  try {
    const usage = await orgUsage(ctx.client, organizationId);
    if (usage.tokens >= cfg.monthlyTokenLimit) {
      await recordUse(ctx.client, { ...base, tools: [], provider: null, model: null, tokens_in: 0, tokens_out: 0, ms: 0, outcome: 'limit' });
      return NextResponse.json({ error: 'copilot_limit' }, { status: 429, ...noStore });
    }
    lastResortAllowed = usage.openaiToday < cfg.lastResortDailyTokens;
  } catch {
    console.error('copilot: usage read failed');
    return NextResponse.json({ error: 'copilot_unavailable' }, { status: 503, ...noStore });
  }

  let meta: AnswerMeta | null = null;
  try {
    // 059: only the changes this person can actually save, mirroring the tables' rules:
    // event details for hosts, organisers and admins (events UPDATE policies); speakers and FAQs
    // for platform admins (on the current database only "Global admins can manage all" allows
    // writes to facilitators and faqs).
    const { data: isAdmin } = await ctx.client.rpc('portal_is_global_admin');
    const canEditDetails = (await canEditEventSettings(ctx.client, eventId, isAdmin === true)) === true;
    const proposalTools = [
      ...(canEditDetails ? ['propose_event_details'] : []),
      ...(isAdmin === true ? ['propose_speaker_updates', 'propose_faqs'] : []),
    ];
    const reply = await answer(ctx.client, eventId, raw as CopilotMessage[], page, createChain({ lastResortAllowed }), (m) => (meta = m), { organizationId, proposalTools });
    await record(ctx.client, base, meta, 'answered');
    return NextResponse.json(reply, noStore);
  } catch (err) {
    const kind = err instanceof ProviderError ? err.kind : 'unavailable';
    console.error('copilot: failed', kind, err instanceof Error ? err.message : '');
    await record(ctx.client, base, meta, err instanceof ProviderError ? 'unavailable' : 'failed');
    return NextResponse.json(
      { error: kind === 'rate_limited' ? 'copilot_busy' : 'copilot_unavailable' },
      { status: kind === 'rate_limited' ? 429 : 503, ...noStore }
    );
  }
}

function record(
  client: Awaited<ReturnType<typeof getCallerClient>>,
  base: { organization_id: string; event_id: string; page: string | null },
  meta: AnswerMeta | null,
  outcome: 'answered' | 'unavailable' | 'failed'
) {
  return recordUse(client, {
    ...base,
    tools: meta?.tools ?? [],
    provider: meta?.provider ?? null,
    model: meta?.model ?? null,
    tokens_in: meta?.usage.prompt ?? 0,
    tokens_out: meta?.usage.completion ?? 0,
    ms: meta?.ms ?? 0,
    outcome,
  });
}
