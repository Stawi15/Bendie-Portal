import { NextRequest, NextResponse } from 'next/server';
import { resolvePlannerEventAccess } from '@/lib/plannerModuleAccess';
import { computePlannerReadinessCounts } from '@/lib/plannerReadinessCounts';

/**
 * Feature 016 (main-tab performance pass) — the Dashboard's Planner readiness
 * COUNTS in one request. The Dashboard used to fire eight Planner collection
 * requests (people, tasks, vendors, checklist, flights, hotels, movements,
 * production), each re-running the full Portal + Planner authorization chain
 * and returning whole collections only so the browser could count them. They
 * were never cancelled, so leaving the Dashboard left up to eight long requests
 * holding the browser's same-origin connections (see spec pass 23).
 *
 * One access chain (`plannerModuleAccess`), per-module capabilities with the
 * exact per-route precedence, then only the modules the caller may VIEW are
 * read and counted server-side. A module the caller can't view — or whose read
 * fails — comes back as `null` ("Not available"), exactly what a 403/error from
 * that module's own route produced before. No row data is returned, only counts.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  if (!eventId) return NextResponse.json({ error: 'event_not_found' }, { status: 404 });

  const access = await resolvePlannerEventAccess(eventId, 'planner-readiness');
  if (access.kind === 'error') return NextResponse.json({ error: access.error }, { status: access.httpStatus });
  if (access.kind === 'phase') return NextResponse.json({ ok: true, status: access.status });

  // Feature 034: the counting moved to src/lib/plannerReadinessCounts.ts (same output).
  const counts = await computePlannerReadinessCounts(access);
  return NextResponse.json({ ok: true, counts });
}
