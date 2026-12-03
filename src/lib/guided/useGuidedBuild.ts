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
  const needsReport = stored === true || (stored === null && isCreator);
  const { report, state, load } = useEventReadiness(eventId, needsReport && !!eventId);

  const on = stored === undefined ? false : (stored ?? (report ? guidedDefault({ isCreator, headline: report.headline }) : false));

  // Refresh when moving to another page, so a save shows up in the steps.
  const lastKey = useRef(ws.activeSectionKey);
  useEffect(() => {
    if (lastKey.current === ws.activeSectionKey) return;
    lastKey.current = ws.activeSectionKey;
    if (on) void load();
  }, [ws.activeSectionKey, on, load]);

  const setOn = (value: boolean) => {
    setStored(value);
    if (key) {
      try {
        window.localStorage.setItem(key, value ? '1' : '0');
      } catch {
        /* private mode: the choice lasts for this visit */
      }
    }
    if (value && !report) void load();
  };

  const steps = useMemo(() => (report ? buildSteps(report) : []), [report]);
  const current = currentStepId(steps, ws.activeSectionKey);
  return { on, setOn, ready: stored !== undefined, report, state, load, steps, current };
}

export type GuidedBuild = ReturnType<typeof useGuidedBuild>;
