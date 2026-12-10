import 'server-only';
import { NextResponse } from 'next/server';
import { getCallerClient } from '@/lib/readiness/server';
import { aiConfig, copilotConfigured } from './config';
import { checkUserLimits, orgCopilotOn, orgUsage, recordUse, type UsageRecord } from './usage';

/**
 * Features 055/056 — shared by the organisation-level AI routes (document import, event brief):
 * the signed-in caller, whether the organisation's Copilot is on, and the monthly limit check
 * (fail closed; a refused request is recorded). Same rules as the event Copilot (054).
 */
export const noStore = { headers: { 'Cache-Control': 'no-store' } };
export const fail = (error: string, status: number, extra?: Record<string, unknown>) => NextResponse.json({ error, ...extra }, { status, ...noStore });

export async function orgGate(organizationId: string) {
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
  return { client, enabled, userId: user.id };
}

/**
 * 036/054 — the event Copilot's gate (moved here in 067a so the attachments route shares it): the
 * signed-in caller, the event (visible to them), its organisation and whether its Copilot is on.
 */
export async function eventGate(eventId: string) {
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
  return { client, organizationId, enabled, userId: user.id };
}

type Client = Awaited<ReturnType<typeof getCallerClient>>;
type Base = Pick<UsageRecord, 'organization_id' | 'event_id' | 'page'>;

/** null = go ahead (with whether the last-resort provider may be used); otherwise the response to send. */
export async function limitCheck(client: Client, organizationId: string, base: Base, userId: string): Promise<{ lastResortAllowed: boolean } | { error: NextResponse }> {
  const cfg = aiConfig();
  const personal = await userLimitGate(client, userId);
  if (personal) return { error: personal };
  try {
    const usage = await orgUsage(client, organizationId);
    if (usage.tokens >= cfg.monthlyTokenLimit) {
      await recordUse(client, { ...base, tools: [], provider: null, model: null, tokens_in: 0, tokens_out: 0, ms: 0, outcome: 'limit' });
      return { error: fail('copilot_limit', 429) };
    }
    return { lastResortAllowed: usage.openaiToday < cfg.lastResortDailyTokens };
  } catch {
    return { error: fail('copilot_unavailable', 503) };
  }
}

/**
 * Feature 067a — the person's own limits before any AI call (FR-019, FR-020): 429
 * copilot_user_limit with minutes to wait; 503 copilot_unavailable when unreadable.
 */
export async function userLimitGate(client: Client, userId: string): Promise<NextResponse | null> {
  try {
    const r = await checkUserLimits(client, userId);
    return r.ok ? null : fail('copilot_user_limit', 429, { retryAfterMinutes: r.retryAfterMinutes });
  } catch (err) {
    // Still fail closed (FR-020); say plainly when the cause is a missing migration.
    const code = (err as { code?: string })?.code ?? '';
    console.error(
      code === 'PGRST202' || code === '42883'
        ? 'copilot: ai_user_usage() is missing — apply supabase/migrations/copilot_attachments_limits.sql (runbook migration 6)'
        : `copilot: user usage read failed ${code}`
    );
    return fail('copilot_unavailable', 503);
  }
}
