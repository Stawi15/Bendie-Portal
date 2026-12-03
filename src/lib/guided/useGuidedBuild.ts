'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useEventReadiness } from '@/lib/readiness/useEventReadiness';
import { buildSteps, currentStepId, guidedDefault, guidedStorageKey } from '@/lib/guided/steps';
import type { EventWorkspace } from '@/lib/useEventWorkspace';

/**
 * Feature 048a — Guided build state for one person and event: the on/off choice (stored in
 * this browser; default from `guidedDefault`), the readiness report it's built from, and the
 * steps. Readiness is only read when guided build is on, or when its default must be decided.
 */
/** Wait after a page change before refreshing (the page's own reads go first), and the shortest gap between refreshes. */
const REFRESH_DELAY_MS = 1500;
const REFRESH_GAP_MS = 5000;

export function useGuidedBuild(ws: EventWorkspace) {
  const { user } = useAuth();
  const eventId = ws.eventId;
  const key = user?.id && eventId ? guidedStorageKey(user.id, eventId) : null;

  // undefined = not read yet; null = no choice stored.
  const [stored, setStored] = useState<boolean | null | undefined>(undefined);
  useEffect(() => {
    if (!key) return;
    let v: string | null = null;
    try {
      v = window.localStorage.getItem(key);
    } catch {
      v = null;
    }
    setStored(v === '1' ? true : v === '0' ? false : null);
  }, [key]);

  const event = ws.currentEvent?.id === eventId ? ws.currentEvent : null;
  const isCreator = !!user?.id && !!event?.created_by && event.created_by === user.id;

  // 048a review: the creator's default, once decided, is kept for this browser session, so
  // later page loads don't read readiness just to decide it. undefined = not read yet.
  const [sessionDefault, setSessionDefault] = useState<boolean | null | undefined>(undefined);
  useEffect(() => {
    if (!key) return;
    let v: string | null = null;
    try {
      v = window.sessionStorage.getItem(`${key}.default`);
    } catch {
      v = null;
    }
    setSessionDefault(v === '1' ? true : v === '0' ? false : null);
  }, [key]);

  const needsReport = stored === true || (stored === null && isCreator && sessionDefault !== undefined && sessionDefault !== false);
  const { report, state, load } = useEventReadiness(eventId, needsReport && !!eventId);

  const computedDefault = report ? guidedDefault({ isCreator, headline: report.headline }) : null;
  useEffect(() => {
    if (!key || stored !== null || !isCreator || computedDefault === null) return;
    try {
      window.sessionStorage.setItem(`${key}.default`, computedDefault ? '1' : '0');
    } catch {
      /* not stored: decided again on the next load */
    }
  }, [key, stored, isCreator, computedDefault]);

  const on = stored === undefined ? false : (stored ?? computedDefault ?? (isCreator && sessionDefault === true));

  // Refresh after moving to another page, so a save shows up in the steps. 048a review: wait
  // until the page has had time to load its own data, and skip if it was just refreshed.
  const lastKey = useRef(ws.activeSectionKey);
  const lastLoadAt = useRef(0);
  useEffect(() => {
    if (report) lastLoadAt.current = Date.now();
  }, [report]);
  // A page change marks a refresh as pending; it stays pending until it runs, so an effect
  // re-run (which clears the timer) schedules it again instead of dropping it.
  const pending = useRef(false);
  useEffect(() => {
    if (lastKey.current === ws.activeSectionKey) return;
    lastKey.current = ws.activeSectionKey;
    pending.current = true;
  }, [ws.activeSectionKey]);
  useEffect(() => {
    if (!on || !pending.current) return;
    const t = window.setTimeout(() => {
      pending.current = false;
      if (Date.now() - lastLoadAt.current >= REFRESH_GAP_MS) void load();
    }, REFRESH_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [ws.activeSectionKey, on, load]);

  // 048a review: "All pages" shows the normal menu for now without changing the setting.
  const [peek, setPeek] = useState(false);

  const setOn = (value: boolean) => {
    setPeek(false);
    setStored(value);
    if (key) {
      try {
        window.localStorage.setItem(key, value ? '1' : '0');
      } catch {
        /* private mode: the choice lasts for this visit */
      }
    }
    // Turning it on enables the read in useEventReadiness; no second read here.
  };

  const steps = useMemo(() => (report ? buildSteps(report) : []), [report]);
  const current = currentStepId(steps, ws.activeSectionKey);
  return { on, setOn, peek, setPeek, showSteps: on && !peek, ready: stored !== undefined, report, state, load, steps, current };
}

export type GuidedBuild = ReturnType<typeof useGuidedBuild>;
