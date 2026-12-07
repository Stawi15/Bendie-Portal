'use client';

import { createContext, useContext } from 'react';
import { useGuidedBuild, type GuidedBuild } from '@/lib/guided/useGuidedBuild';
import type { EventWorkspace } from '@/lib/useEventWorkspace';

/**
 * Feature 060 — one Guided build state per event workspace, shared by the sidebar (steps,
 * switch) and the page's step header, so both always agree (048a had it in the sidebar only).
 */
const GuidedCtx = createContext<GuidedBuild | null>(null);

export function GuidedBuildProvider({ ws, children }: { ws: EventWorkspace; children: React.ReactNode }) {
  const guided = useGuidedBuild(ws);
  return <GuidedCtx.Provider value={guided}>{children}</GuidedCtx.Provider>;
}

export function useGuided(): GuidedBuild {
  const g = useContext(GuidedCtx);
  if (!g) throw new Error('useGuided must be used inside GuidedBuildProvider');
  return g;
}

/** For parts that may render outside a Studio 2.0 event workspace (e.g. the Overview). */
export const useGuidedOptional = () => useContext(GuidedCtx);
