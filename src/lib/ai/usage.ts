import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { dayStartUtc, monthStartUtc, parseUsage, userLimitDecision, USER_LIMITS, type OrgUsage, type ProviderId, type UserLimitResult } from './chain';
import type { AttachmentCounts } from './attachments';
import type { AiActionOutcome } from '@/types/database';

/**
 * Feature 054 — the Copilot switch, usage and records, all through the caller's own client
 * (RLS: members read their organisation's switch; records are added as yourself and never
 * changed). No message text, tool results or contact data are ever written.
 */

export async function orgCopilotOn(client: SupabaseClient, organizationId: string): Promise<boolean> {
  const { data, error } = await client.from('organization_ai').select('enabled').eq('organization_id', organizationId).maybeSingle();
  if (error) throw error;
  return !!(data as { enabled?: boolean } | null)?.enabled;
}

export async function orgUsage(client: SupabaseClient, organizationId: string, now = new Date()): Promise<OrgUsage> {
  const { data, error } = await client.rpc('ai_org_usage', {
    p_organization_id: organizationId,
    p_month_start: monthStartUtc(now).toISOString(),
    p_day_start: dayStartUtc(now).toISOString(),
  });
  if (error) throw error;
  return parseUsage(data);
}

export type UsageRecord = {
  organization_id: string;
  event_id: string | null;
  page: string | null;
  tools: { name: string; ok: boolean }[];
  provider: ProviderId | null;
  model: string | null;
  tokens_in: number;
  tokens_out: number;
  ms: number;
  outcome: AiActionOutcome;
  /** 067a: counts only, never names or text. Omitted when nothing was attached. */
  attachments?: AttachmentCounts;
};

/** Never throws: a failed record is logged (without content) and the answer still goes back. */
export async function recordUse(client: SupabaseClient, row: UsageRecord): Promise<void> {
  try {
    const { error } = await client.from('ai_action_log').insert({
      ...row,
      tools: row.tools.slice(0, 20).map((t) => ({ name: t.name.slice(0, 40), ok: t.ok })),
      page: row.page?.slice(0, 60) ?? null,
      model: row.model?.slice(0, 80) ?? null,
      tokens_in: Math.max(0, Math.round(row.tokens_in)),
      tokens_out: Math.max(0, Math.round(row.tokens_out)),
      ms: Math.max(0, Math.round(row.ms)),
      ...(row.attachments ? { attachments: row.attachments } : {}),
    });
    if (error) console.error('copilot: usage record failed', error.code ?? '');
  } catch {
    console.error('copilot: usage record failed');
  }
}

/**
 * Feature 067a — the person's own limits (20 per 10 minutes, 200 per UTC day) across every AI
 * request that records usage. Throws when the counts can't be read: callers fail closed (503).
 */
export async function checkUserLimits(client: SupabaseClient, userId: string, now = new Date()): Promise<UserLimitResult> {
  const since = new Date(now.getTime() - USER_LIMITS.windowMinutes * 60_000);
  const { data, error } = await client.rpc('ai_user_usage', { p_since: since.toISOString(), p_day_start: dayStartUtc(now).toISOString() });
  if (error) throw error;
  const decision = userLimitDecision(data, now);
  if (decision.ok || decision.retryAfterMinutes > USER_LIMITS.windowMinutes) return decision;
  // Over the 10-minute limit: wait until the oldest counted request in the window drops out.
  const { data: rows } = await client
    .from('ai_action_log')
    .select('created_at')
    .eq('user_id', userId)
    .neq('outcome', 'limit')
    .or('page.is.null,page.not.like.proposal:*')
    .gte('created_at', since.toISOString())
    .order('created_at', { ascending: false })
    .range(USER_LIMITS.perWindow - 1, USER_LIMITS.perWindow - 1);
  const oldest = (rows as { created_at: string }[] | null)?.[0]?.created_at;
  return userLimitDecision(data, now, oldest ? new Date(oldest) : null);
}
