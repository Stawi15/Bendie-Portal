'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ReadinessReport } from '@/lib/readiness/types';

/**
 * Feature 048a — an event's readiness report on the client, lifted verbatim from
 * ReadinessPanel (034) so the Overview panel and the guided-build checklist share one read
 * (GET /api/events/[eventId]/readiness, computed as the signed-in person).
 */
/** `enabled` (048a addition, default on): false skips the read, e.g. while guided build is off. */
/**
 * Feature 049b review: the Overview's panel and the guided-build checklist both read readiness
 * (≈0.8 s on the server). Reads started within 2 s of each other share one request. An
 * abandoned consumer just ignores the answer. Failures aren't kept.
 */
const SHARE_MS = 2000;
const inflightReadiness = new Map<string, { at: number; report: Promise<ReadinessReport> }>();
function sharedReadiness(eventId: string): Promise<ReadinessReport> {
  const hit = inflightReadiness.get(eventId);
  if (hit && Date.now() - hit.at < SHARE_MS) return hit.report;
  const report = fetch(`/api/events/${eventId}/readiness`, { cache: 'no-store' }).then(async (res) => {
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as ReadinessReport;
  });
  inflightReadiness.set(eventId, { at: Date.now(), report });
  report.catch(() => inflightReadiness.delete(eventId));
  return report;
}

export function useEventReadiness(eventId: string, enabled = true) {
  const [report, setReport] = useState<ReadinessReport | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setState('loading');
      try {
        const report = await sharedReadiness(eventId);
        if (signal?.aborted) return;
        setReport(report);
        setState('ready');
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setState('error');
      }
    },
    [eventId]
  );

  useEffect(() => {
    if (!enabled) return;
    const c = new AbortController();
    void load(c.signal);
    return () => c.abort();
  }, [load, enabled]);

  return { report, state, load };
}
