'use client';

/**
 * Feature 067b — "Show these": the Copilot hands a list page the records of an answer.
 * The ids go through sessionStorage (never the address or history) and the page is opened
 * with `?show=copilot`; the page reads them once, removes the parameter and shows only those
 * rows with a "Showing N from Copilot · Clear" chip.
 */
import { useCallback, useEffect, useState } from 'react';
import type { ListKey } from '@/lib/ai/analysis/catalog';

const MAX_IDS = 5_000;
const key = (eventId: string, list: ListKey) => `copilot-selection:${eventId}:${list}`;

/** Where each list lives (page path under the event, plus any view parameter). */
export const SELECTION_PAGES: Partial<Record<ListKey, string>> = {
  participants: 'planner-people?product=planner',
  tasks: 'planner-tasks?product=planner',
  vendors: 'planner-vendors?product=planner',
  flights: 'planner-logistics?product=planner&view=flights',
  hotels: 'planner-logistics?product=planner&view=hotels',
  speakers: 'facilitators',
};

/** Saves the ids and returns the address to open, or null when the list's page can't narrow. */
export function saveSelection(eventId: string, list: ListKey, ids: string[]): string | null {
  const page = SELECTION_PAGES[list];
  if (!page || !ids.length || ids.length > MAX_IDS) return null;
  try {
    sessionStorage.setItem(key(eventId, list), JSON.stringify({ ids, at: new Date().toISOString() }));
  } catch {
    return null;
  }
  return `/portal/events/${eventId}/${page}${page.includes('?') ? '&' : '?'}show=copilot`;
}

/**
 * The selection for a list page, when it was opened from "Show these". Read once: the stored ids
 * are removed as they are read, and the `show` parameter is removed with the history API (as
 * `useRecordAddress` does) by the list that finds its ids. `list` null = this table can't narrow.
 */
export function useCopilotSelection(eventId: string, list: ListKey | null): { ids: Set<string> | null; clear: () => void } {
  const [ids, setIds] = useState<Set<string> | null>(null);
  useEffect(() => {
    if (!list) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('show') !== 'copilot') return;
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(key(eventId, list));
      sessionStorage.removeItem(key(eventId, list));
    } catch {
      return;
    }
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as { ids?: unknown };
      if (Array.isArray(parsed?.ids)) setIds(new Set(parsed.ids.filter((x): x is string => typeof x === 'string').slice(0, MAX_IDS)));
    } catch {
      /* no selection */
    }
    url.searchParams.delete('show');
    window.history.replaceState(window.history.state, '', url.toString());
  }, [eventId, list]);
  const clear = useCallback(() => setIds(null), []);
  return { ids, clear };
}
