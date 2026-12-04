import 'server-only';
import { NextResponse } from 'next/server';
import { getCallerClient } from '@/lib/readiness/server';
import { aiConfig, copilotConfigured } from './config';
import { orgCopilotOn, orgUsage, recordUse, type UsageRecord } from './usage';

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
  return { client, enabled };
}

type Client = Awaited<ReturnType<typeof getCallerClient>>;
type Base = Pick<UsageRecord, 'organization_id' | 'event_id' | 'page'>;

/** null = go ahead (with whether the last-resort provider may be used); otherwise the response to send. */
export async function limitCheck(client: Client, organizationId: string, base: Base): Promise<{ lastResortAllowed: boolean } | { error: NextResponse }> {
  const cfg = aiConfig();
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
