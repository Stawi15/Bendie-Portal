'use client';

import type { BriefKind } from './eventBrief';

/**
 * Feature 056 — the brief an event was created from, kept only in this browser tab (session
 * storage) so its Overview can say what else the brief contains and the import windows can read
 * it (055). Nothing is stored on the server. Every access is guarded: storage may be blocked.
 */
export type KeptBrief = { text: string; documentName: string; counts: Record<BriefKind, number>; savedAt: number };

const key = (eventId: string) => `bendie.brief.${eventId}`;

export function saveBrief(eventId: string, brief: Omit<KeptBrief, 'savedAt'>): void {
  try {
    sessionStorage.setItem(key(eventId), JSON.stringify({ ...brief, savedAt: Date.now() }));
  } catch {
    /* not kept: the Overview card and "Use the brief" simply don't appear */
  }
}

export function readBrief(eventId: string | null | undefined): KeptBrief | null {
  if (!eventId) return null;
  try {
    const raw = sessionStorage.getItem(key(eventId));
    if (!raw) return null;
    const b = JSON.parse(raw) as Partial<KeptBrief>;
    return typeof b.text === 'string' && b.text ? (b as KeptBrief) : null;
  } catch {
    return null;
  }
}

export function forgetBrief(eventId: string): void {
  try {
    sessionStorage.removeItem(key(eventId));
  } catch {
    /* nothing to forget */
  }
}
