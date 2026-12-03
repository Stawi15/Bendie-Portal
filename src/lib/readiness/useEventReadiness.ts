'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ReadinessReport } from '@/lib/readiness/types';

/**
 * Feature 048a — an event's readiness report on the client, lifted verbatim from
 * ReadinessPanel (034) so the Overview panel and the guided-build checklist share one read
 * (GET /api/events/[eventId]/readiness, computed as the signed-in person).
 */
/** `enabled` (048a addition, default on): false skips the read, e.g. while guided build is off. */
export function useEventReadiness(eventId: string, enabled = true) {
  const [report, setReport] = useState<ReadinessReport | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setState('loading');
      try {
        const res = await fetch(`/api/events/${eventId}/readiness`, { signal, cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        setReport((await res.json()) as ReadinessReport);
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
