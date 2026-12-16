import { NextRequest, NextResponse } from 'next/server';
import { getCallerClient } from '@/lib/readiness/server';
import { aiConfig } from '@/lib/ai/config';
import { answer, ProviderError, type AnswerMeta } from '@/lib/ai/orchestrator';
import { createChain } from '@/lib/ai/provider';
import { orgUsage, recordUse } from '@/lib/ai/usage';
import { eventGate, userLimitGate } from '@/lib/ai/orgGate';
import { attachmentCounts, fenceAttachments, validateAttachmentPayload, type AttachmentCounts } from '@/lib/ai/attachments';
import { validateSheetCatalogs } from '@/lib/ai/analysis/catalog';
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
 *
 * Feature 067a: `attachments` (≤ 3, fixed shape: cleaned document text or sheet summaries, never
 * rows) are fenced as untrusted data on this turn's question; the record keeps counts only. The
 * person's own limits (20 per 10 minutes, 200 per day) are checked first (429 copilot_user_limit).
 *
 * Feature 067c: `blankedIds` (0–999) is echoed into a sort answer for the card's note; nothing else trusts it.
 * Feature 067b: `sheets` (≤ 3) are the catalogs of sheets attached earlier in the conversation
 * (names and types only), so analysis questions can use them; the reply may carry `analysis`,
 * a checked plan the browser runs. Still one request and one usage record per question.
 */

const noStore = { headers: { 'Cache-Control': 'no-store' } };

export async function GET(_request: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventGate(eventId);
  if ('error' in ctx) return ctx.error;
  return NextResponse.json({ enabled: ctx.enabled }, noStore);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventGate(eventId);
  if ('error' in ctx) return ctx.error;
  if (!ctx.enabled || !ctx.organizationId) return NextResponse.json({ error: 'copilot_off' }, { status: 403 });
  const organizationId = ctx.organizationId;

  const body = (await request.json().catch(() => null)) as { messages?: unknown; page?: unknown; attachments?: unknown; sheets?: unknown; blankedIds?: unknown } | null;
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
  const attachments = validateAttachmentPayload(body?.attachments, aiConfig().attachmentChars);
  if (!attachments) return NextResponse.json({ error: 'invalid_attachments' }, { status: 400, ...noStore });
  // 067b: sheets attached earlier in this conversation, as names and types only (never rows).
  const sheets = validateSheetCatalogs(body?.sheets);
  if (!sheets) return NextResponse.json({ error: 'invalid_attachments' }, { status: 400, ...noStore });
  const counts = attachments.length ? attachmentCounts(attachments) : undefined;
  // 067c: how many ID-like numbers the attachments route hid in this turn's text (for the card note only).
  const blankedIds = typeof body?.blankedIds === 'number' && Number.isInteger(body.blankedIds) && body.blankedIds >= 0 && body.blankedIds <= 999 ? body.blankedIds : 0;

  const personal = await userLimitGate(ctx.client, ctx.userId);
  if (personal) return personal;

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
    // 059/061: only the changes this person can actually save, mirroring the tables' rules: the
    // event's hosts, organisers and admins, and platform admins, can change event details (events
    // UPDATE policies) and, since 061, speakers and FAQs (organiser_faqs_speakers.sql).
    const { data: isAdmin } = await ctx.client.rpc('portal_is_global_admin');
    const canEdit = (await canEditEventSettings(ctx.client, eventId, isAdmin === true)) === true;
    const proposalTools = canEdit ? ['propose_event_details', 'propose_speaker_updates', 'propose_faqs'] : [];
    const reply = await answer(ctx.client, eventId, raw as CopilotMessage[], page, createChain({ lastResortAllowed }), (m) => (meta = m), {
      organizationId,
      proposalTools,
      attachments: attachments.length ? fenceAttachments(attachments) : undefined,
      sheets,
      blankedIds,
    });
    await record(ctx.client, base, meta, 'answered', counts);
    return NextResponse.json(reply, noStore);
  } catch (err) {
    const kind = err instanceof ProviderError ? err.kind : 'unavailable';
    console.error('copilot: failed', kind, err instanceof Error ? err.message : '');
    await record(ctx.client, base, meta, err instanceof ProviderError ? 'unavailable' : 'failed', counts);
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
  outcome: 'answered' | 'unavailable' | 'failed',
  attachments?: AttachmentCounts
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
    // 070: how many answer sentences the reply check removed (a count only, never text).
    attachments: attachments && meta?.replyRemoved !== undefined ? { ...attachments, replyRemoved: meta.replyRemoved } : attachments,
  });
}
