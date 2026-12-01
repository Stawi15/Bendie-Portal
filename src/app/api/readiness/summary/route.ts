import { NextRequest, NextResponse } from 'next/server';
import { getCallerClient } from '@/lib/readiness/server';
import { loadSummaryData } from '@/lib/readiness/load';
import { evaluateReadiness, summarize } from '@/lib/readiness/evaluate';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_SUMMARY_EVENTS = 200;

/**
 * Feature 034 — readiness headlines for a list of events in one request
 * (organisation Home / Events lists). Computed as the signed-in person; events
 * they can't see are left out. Headline and blocking/warning counts only.
 */
export async function POST(request: NextRequest) {
  const client = await getCallerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { eventIds?: unknown } | null;
  const ids = Array.isArray(body?.eventIds) ? body.eventIds : null;
  if (!ids || ids.length === 0 || ids.length > MAX_SUMMARY_EVENTS || !ids.every((id) => typeof id === 'string' && UUID.test(id)))
    return NextResponse.json({ error: 'invalid_event_ids' }, { status: 400 });

  const snapshots = await loadSummaryData(client, [...new Set(ids as string[])]);
  return NextResponse.json(
    { summaries: snapshots.map((d) => summarize(evaluateReadiness(d))) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
