import { NextRequest, NextResponse } from 'next/server';
import { getCallerClient } from '@/lib/readiness/server';
import { loadEventReadinessData } from '@/lib/readiness/load';
import { evaluateReadiness } from '@/lib/readiness/evaluate';
import { resolvePlannerEventAccess } from '@/lib/plannerModuleAccess';
import { computePlannerReadinessCounts, type PlannerReadinessCounts } from '@/lib/plannerReadinessCounts';

/**
 * Feature 034 — an event's full readiness report, computed as the signed-in
 * person (RLS). Counts, rule ids and record ids only — no personal details.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const client = await getCallerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });

  const { data: event } = await client
    .from('events')
    .select('id,planner_provisioning_status')
    .eq('id', eventId)
    .maybeSingle();
  if (!event) return NextResponse.json({ error: 'event_not_found' }, { status: 404 });

  // Planner coverage only for a Planner event that is set up; otherwise left out.
  let planner: PlannerReadinessCounts | null | undefined = undefined;
  if (event.planner_provisioning_status === 'succeeded') {
    try {
      const access = await resolvePlannerEventAccess(eventId, 'readiness');
      planner = access.kind === 'ready' ? await computePlannerReadinessCounts(access, 'readiness') : null;
    } catch (err) {
      console.error('readiness: planner counts failed', err);
      planner = null;
    }
  }

  const data = await loadEventReadinessData(client, eventId, planner);
  if (!data) return NextResponse.json({ error: 'event_not_found' }, { status: 404 });
  return NextResponse.json(evaluateReadiness(data), { headers: { 'Cache-Control': 'no-store' } });
}
