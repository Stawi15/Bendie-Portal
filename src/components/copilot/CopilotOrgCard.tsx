'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { OrgSwitch } from '@/components/form/OrgSwitch';
import { StatusBadge } from '@/components/data/StatusBadge';
import { dayStartUtc, monthStartUtc, parseUsage, usedShare, WARN_SHARE, type OrgUsage, type ProviderId } from '@/lib/ai/chain';

/**
 * Feature 054 — the Copilot switch and this month's use, on an organisation's admin page
 * (platform admins). The switch is organization_ai (only platform admins can write it); usage
 * comes from ai_org_usage(); the limit and provider names from the server (settings).
 */

type Limits = {
  globalOn: boolean;
  monthlyTokenLimit: number;
  lastResortDailyTokens: number;
  providers: { id: ProviderId; model: string; lastResort: boolean }[];
};

const PROVIDER_LABEL: Record<ProviderId, string> = { groq: 'Groq', gemini: 'Gemini', openai: 'OpenAI' };
const fmt = (n: number) => new Intl.NumberFormat('en-ZA').format(n);

export function CopilotOrgCard({ organizationId, organizationName }: { organizationId: string; organizationName: string }) {
  const [state, setState] = useState<{
    status: 'loading' | 'ready' | 'error';
    enabled: boolean;
    changedAt: string | null;
    usage: OrgUsage | null;
    limits: Limits | null;
  }>({ status: 'loading', enabled: false, changedAt: null, usage: null, limits: null });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setState((s) => ({ ...s, status: 'loading' }));
    const now = new Date();
    const [sw, usage, limits] = await Promise.all([
      supabase.from('organization_ai').select('enabled,changed_at').eq('organization_id', organizationId).maybeSingle(),
      supabase.rpc('ai_org_usage', {
        p_organization_id: organizationId,
        p_month_start: monthStartUtc(now).toISOString(),
        p_day_start: dayStartUtc(now).toISOString(),
      }),
      fetch(`/api/organizations/${organizationId}/copilot`, { cache: 'no-store' })
        .then((r) => (r.ok ? (r.json() as Promise<Limits>) : null))
        .catch(() => null),
    ]);
    if (sw.error || usage.error || !limits) {
      setState({ status: 'error', enabled: false, changedAt: null, usage: null, limits: null });
      return;
    }
    setState({
      status: 'ready',
      enabled: !!sw.data?.enabled,
      changedAt: sw.data?.changed_at ?? null,
      usage: parseUsage(usage.data),
      limits,
    });
  };
  useEffect(() => {
    void load();
  }, [organizationId]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = async (enabled: boolean) => {
    setSaving(true);
    const { error } = await supabase.from('organization_ai').upsert({ organization_id: organizationId, enabled }, { onConflict: 'organization_id' });
    setSaving(false);
    if (error) {
      toast.error('Couldn’t change the Copilot switch. Try again.');
      return;
    }
    toast.success(enabled ? `Copilot is on for ${organizationName}` : `Copilot is off for ${organizationName}`);
    await load();
  };

  const u = state.usage;
  const l = state.limits;
  const share = u && l ? usedShare(u.tokens, l.monthlyTokenLimit) : 0;
  const answered = u ? (Object.entries(u.byProvider) as [ProviderId, number][]).filter(([, n]) => n > 0) : [];

  return (
    <section aria-labelledby="copilot-org" className="bg-white border border-outline-variant rounded-[20px] panel-shadow p-5">
      <h2 id="copilot-org" className="font-semibold text-on-surface mb-1">
        Copilot
      </h2>
      <p className="text-sm text-on-surface-variant mb-3">
        When on, this organisation’s members can ask the Copilot in Studio 2.0 event pages. It reads and drafts; it never changes anything.
      </p>
      {state.status === 'loading' ? (
        <div className="h-9 rounded-ui-md bg-surface-container-low animate-pulse" aria-busy="true" />
      ) : state.status === 'error' || !u || !l ? (
        <div className="flex items-center gap-3 text-sm text-on-surface-variant">
          Couldn’t read the Copilot settings.
          <button type="button" className="btn-secondary" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <OrgSwitch label="Copilot for this organisation" enabled={state.enabled} saving={saving} changedAt={state.changedAt} onChange={(on) => void set(on)} />
          {!l.globalOn && (
            <p className="text-xs text-on-surface-variant">The Copilot is switched off for everyone on this server (AI_ENABLED), so this switch has no effect yet.</p>
          )}
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="text-on-surface-variant">This month</span>
              <span className="tabular-nums text-on-surface">
                <span className="font-medium">{fmt(u.tokens)}</span> of {fmt(l.monthlyTokenLimit)} tokens
              </span>
            </div>
            <div
              className="mt-1.5 h-1.5 rounded-full bg-surface-container overflow-hidden"
              role="meter"
              aria-label="Share of this month’s Copilot limit used"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, Math.round(share * 100))}
            >
              <div className={`h-full rounded-full ${share >= WARN_SHARE ? 'bg-status-warning-fg' : 'bg-primary'}`} style={{ width: `${Math.min(100, share * 100)}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
              <span className="tabular-nums">
                {fmt(u.questions)} {u.questions === 1 ? 'question' : 'questions'}
              </span>
              {u.refused > 0 && <span className="tabular-nums">· {fmt(u.refused)} refused (limit reached)</span>}
              {answered.length > 0 && (
                <span className="tabular-nums">· answered by {answered.map(([id, n]) => `${PROVIDER_LABEL[id]} ${fmt(n)}`).join(', ')}</span>
              )}
              {share >= 1 ? (
                <StatusBadge.Blocking>Limit reached: paused until next month</StatusBadge.Blocking>
              ) : share >= WARN_SHARE ? (
                <StatusBadge.Warning>{Math.round(share * 100)}% of the monthly limit used</StatusBadge.Warning>
              ) : null}
            </div>
          </div>
          <p className="text-xs text-on-surface-variant">
            Providers, in order: {l.providers.length ? l.providers.map((p) => `${PROVIDER_LABEL[p.id]} (${p.model}${p.lastResort ? `, last resort, ${fmt(l.lastResortDailyTokens)} tokens a day` : ''})`).join(' → ') : 'none configured'}.
          </p>
        </div>
      )}
    </section>
  );
}
