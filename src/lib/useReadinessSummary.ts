'use client';

import { useEffect, useState } from 'react';
import type { ReadinessSummary } from '@/lib/readiness/types';

const CHUNK = 200;

/**
 * Feature 034 — readiness headlines for a list of events: one POST per 200 events
 * (normally one request for the whole list). `null` while loading; a failed load
 * gives an empty map (the list shows "—").
 */
export function useReadinessSummary(eventIds: string[]): Record<string, ReadinessSummary> | null {
  const key = [...eventIds].sort().join(',');
  const [map, setMap] = useState<Record<string, ReadinessSummary> | null>(null);

  useEffect(() => {
    if (!key) {
      setMap({});
      return;
    }
    const ids = key.split(',');
    const controller = new AbortController();
    setMap(null);
    const chunks = Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) => ids.slice(i * CHUNK, i * CHUNK + CHUNK));
    Promise.all(
      chunks.map((chunk) =>
        fetch('/api/readiness/summary', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ eventIds: chunk }),
          signal: controller.signal,
        }).then((r) => (r.ok ? (r.json() as Promise<{ summaries: ReadinessSummary[] }>) : { summaries: [] }))
      )
    )
      .then((results) => {
        if (controller.signal.aborted) return;
        setMap(Object.fromEntries(results.flatMap((r) => r.summaries).map((s) => [s.eventId, s])));
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setMap({});
      });
    return () => controller.abort();
  }, [key]);

  return map;
}
