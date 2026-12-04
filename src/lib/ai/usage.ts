import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { dayStartUtc, monthStartUtc, parseUsage, type OrgUsage, type ProviderId } from './chain';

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
  outcome: 'answered' | 'limit' | 'unavailable' | 'failed';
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
    });
    if (error) console.error('copilot: usage record failed', error.code ?? '');
  } catch {
    console.error('copilot: usage record failed');
  }
}
