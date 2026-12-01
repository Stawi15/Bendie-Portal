import { NextRequest, NextResponse } from 'next/server';
import { getCallerClient } from '@/lib/readiness/server';
import { isCopilotEnabledFor } from '@/lib/ai/config';
import { answer, ProviderError } from '@/lib/ai/orchestrator';
import type { CopilotMessage } from '@/lib/ai/shared';

/**
 * Feature 036 — the Copilot prototype (read and draft only).
 * GET  → { enabled } for this event (kill switch + allowed organisations + key).
 * POST { messages, page } → { reply, isDraft, links, tools }.
 * Runs as the signed-in person; the event must be visible to them.
 */

async function context(eventId: string) {
  const client = await getCallerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: 'not_authenticated' }, { status: 401 }) };
  const { data: event } = await client.from('events').select('id,organization_id').eq('id', eventId).maybeSingle();
  if (!event) return { error: NextResponse.json({ error: 'event_not_found' }, { status: 404 }) };
  return { client, enabled: isCopilotEnabledFor((event as { organization_id: string | null }).organization_id) };
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await context(eventId);
  if ('error' in ctx) return ctx.error;
  return NextResponse.json({ enabled: ctx.enabled }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await context(eventId);
  if ('error' in ctx) return ctx.error;
  if (!ctx.enabled) return NextResponse.json({ error: 'copilot_off' }, { status: 403 });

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

  try {
    const reply = await answer(ctx.client, eventId, raw as CopilotMessage[], page);
    return NextResponse.json(reply, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const kind = err instanceof ProviderError ? err.kind : 'unavailable';
    console.error('copilot: failed', kind, err instanceof Error ? err.message : '');
    return NextResponse.json({ error: kind === 'rate_limited' ? 'copilot_busy' : 'copilot_unavailable' }, { status: kind === 'rate_limited' ? 429 : 503 });
  }
}
