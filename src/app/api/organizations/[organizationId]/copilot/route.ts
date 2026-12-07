import { NextRequest, NextResponse } from 'next/server';
import { getCallerClient } from '@/lib/readiness/server';
import { aiConfig } from '@/lib/ai/config';

/**
 * Feature 054 — for the Copilot card on an organisation's admin page (platform admins only):
 * the limits, which are server settings, and the names of the providers that have a key
 * (never the keys). Usage itself comes from ai_org_usage() in the browser.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ organizationId: string }> }) {
  await params;
  const client = await getCallerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });
  const { data: isAdmin } = await client.rpc('portal_is_global_admin');
  if (isAdmin !== true) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const c = aiConfig();
  return NextResponse.json(
    {
      globalOn: c.enabled,
      monthlyTokenLimit: c.monthlyTokenLimit,
      lastResortDailyTokens: c.lastResortDailyTokens,
      // One entry per model (058: a model may be listed once per key).
      providers: c.providers
        .filter((p) => p.apiKey)
        .filter((p, i, all) => all.findIndex((q) => q.id === p.id && q.model === p.model) === i)
        .map((p) => ({ id: p.id, model: p.model, lastResort: !!p.lastResort })),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
