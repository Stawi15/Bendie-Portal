'use client';

/**
 * Feature 067c — "Where this goes" → Review: the Copilot hands a list page the rows of one group,
 * and the page opens its own import window with them (FR-007, FR-008, research R3).
 *
 * The rows hold personal data, so they live in this module's memory only: never in storage, the
 * address or history. Client-side navigation keeps them; a reload drops them (by design). The page
 * reads them once (`?import=copilot`), and reports back when the import finished (`done`) so the
 * card can tick the group off.
 */
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { ImportDestination } from '@/lib/ai/sorter/destinations';

/** Most rows one Review hands over; the rest stay for a second round (spec edge case). */
export const MAX_HANDOFF_ROWS = 500;

export type HandOff = { eventId: string; destination: ImportDestination; groupKey: string; headers: string[]; rows: Record<string, string>[]; note: string };

const pending = new Map<string, HandOff>();
const doneListeners = new Set<(groupKey: string) => void>();
/** Pages already showing when Review is pressed (Flights, then Hotel stays on Logistics). */
const handOffListeners = new Set<(eventId: string, destination: ImportDestination) => void>();
const slot = (eventId: string, destination: ImportDestination) => `${eventId}:${destination}`;

/** Where each destination's import window lives (page under the event, plus any view parameter). */
export const IMPORT_PAGES: Record<ImportDestination, string> = {
  speakers: 'facilitators',
  sessions: 'agenda',
  participants: 'planner-people?product=planner',
  flights: 'planner-logistics?product=planner&view=flights',
  hotels: 'planner-logistics?product=planner&view=hotels',
  vendors: 'planner-vendors?product=planner',
  tasks: 'planner-tasks?product=planner',
  checklist: 'planner-checklist?product=planner',
};

/** Keeps the rows (at most MAX_HANDOFF_ROWS) and returns the address to open. */
export function handOff(h: HandOff): string {
  const rows = h.rows.slice(0, MAX_HANDOFF_ROWS);
  const headers = h.headers.length ? h.headers : [...new Set(rows.flatMap((r) => Object.keys(r)))];
  pending.set(slot(h.eventId, h.destination), { ...h, headers, rows });
  handOffListeners.forEach((l) => l(h.eventId, h.destination));
  const page = IMPORT_PAGES[h.destination];
  return `/portal/events/${h.eventId}/${page}${page.includes('?') ? '&' : '?'}import=copilot`;
}

/** Tells the card a group was imported. */
export function markDone(groupKey: string) {
  doneListeners.forEach((l) => l(groupKey));
}

/** Subscribes to finished imports; returns the unsubscribe. */
export function onDone(listener: (groupKey: string) => void): () => void {
  doneListeners.add(listener);
  return () => doneListeners.delete(listener);
}

/** Forgets every hand-off (the conversation was cleared). */
export function clearHandOffs() {
  pending.clear();
}

/** Reads (and removes) a hand-off; exported for tests. */
export function takeHandOff(eventId: string, destination: ImportDestination): HandOff | null {
  const h = pending.get(slot(eventId, destination)) ?? null;
  pending.delete(slot(eventId, destination));
  return h;
}

/**
 * The rows for a page opened from Review. Read once: the hand-off is removed as it is read, and
 * the `import` parameter is removed with the history API. `done()` reports the import to the card;
 * `cancel()` just closes (the group stays to review). `destination` null = not this page.
 */
export function useCopilotImport(eventId: string, destination: ImportDestination | null): { handOff: HandOff | null; done: () => void; cancel: () => void } {
  const [current, setCurrent] = useState<HandOff | null>(null);
  // A page already showing takes its rows as soon as Review is pressed.
  useEffect(() => {
    if (!destination) return;
    const on = (e: string, d: ImportDestination) => {
      if (e !== eventId || d !== destination) return;
      const h = takeHandOff(e, d);
      if (h) setCurrent(h);
    };
    handOffListeners.add(on);
    return () => {
      handOffListeners.delete(on);
    };
  }, [eventId, destination]);
  // A page opened by Review reads them from the address.
  const importParam = useSearchParams()?.get('import') ?? null;
  useEffect(() => {
    if (!destination) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('import') !== 'copilot') return;
    const h = takeHandOff(eventId, destination);
    if (h) setCurrent(h);
    url.searchParams.delete('import');
    window.history.replaceState(window.history.state, '', url.toString());
  }, [eventId, destination, importParam]);
  const done = useCallback(() => {
    if (current) markDone(current.groupKey);
    setCurrent(null);
  }, [current]);
  const cancel = useCallback(() => setCurrent(null), []);
  return { handOff: current, done, cancel };
}
