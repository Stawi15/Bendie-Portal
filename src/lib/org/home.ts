import { deriveEventLifecycle } from '@/lib/eventLifecycle';
import type { ReadinessSummary } from '@/lib/readiness/types';

/**
 * Feature 047a — the Studio 2.0 Home (pure). Needs attention comes from the readiness
 * summaries (034; never recomputed here); finished and archived events are left out.
 */

type HomeEvent = { id: string; name: string; status: string | null; starts_at: string | null; ends_at: string | null };
export type ProductFilter = 'all' | 'bendie' | 'planner';
export type EventProducts = Record<string, { bendie: boolean; planner: boolean }>;

/**
 * Current = not completed or archived, and not already over by its dates. A draft keeps
 * the lifecycle "draft" whatever its dates, so a finished draft would otherwise stay
 * current forever, and a future draft would never be "coming up".
 */
export function isCurrentEvent(e: HomeEvent, now = new Date()): boolean {
  const l = deriveEventLifecycle({ status: e.status ?? 'draft', starts_at: e.starts_at, ends_at: e.ends_at } as never, now);
  if (l === 'completed' || l === 'archived') return false;
  const end = e.ends_at ?? e.starts_at;
  return !end || new Date(end).getTime() >= now.getTime();
}
const isCurrent = isCurrentEvent;
const startMs = (e: HomeEvent) => (e.starts_at ? new Date(e.starts_at).getTime() : Number.POSITIVE_INFINITY);

export function matchesProduct(eventId: string, products: EventProducts, filter: ProductFilter): boolean {
  if (filter === 'all') return true;
  return !!products[eventId]?.[filter];
}

export type AttentionRow<E> = { event: E; blocking: number; warnings: number };

/** Current events with blocking issues or warnings: most blocking first, then soonest. */
export function needsAttention<E extends HomeEvent>(events: E[], summaries: Record<string, ReadinessSummary>, now = new Date()): AttentionRow<E>[] {
  return events
    .filter((e) => isCurrent(e, now))
    .map((e) => ({ event: e, blocking: summaries[e.id]?.blocking ?? 0, warnings: summaries[e.id]?.warnings ?? 0 }))
    .filter((r) => r.blocking > 0 || r.warnings > 0)
    .sort((a, b) => b.blocking - a.blocking || startMs(a.event) - startMs(b.event));
}

/** Current events (including drafts) by start date, undated last. */
export function comingUp<E extends HomeEvent>(events: E[], limit = 5, now = new Date()): E[] {
  return events
    .filter((e) => isCurrent(e, now))
    .sort((a, b) => startMs(a) - startMs(b))
    .slice(0, limit);
}
