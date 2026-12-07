'use client';

import { useEffect, useRef } from 'react';
import type { ProposalKind } from './proposals';

/** Feature 059 — fired by the Copilot's proposal card after an approved change or an undo. */
export const RECORDS_CHANGED = 'bendie:records-changed';

/** Run `onChange` when a Copilot proposal of this kind was applied or undone (the page reloads its data). */
export function useRecordsChanged(kind: ProposalKind, onChange: () => void) {
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const handler = (e: Event) => {
      if ((e as CustomEvent<{ kind?: string }>).detail?.kind === kind) cb.current();
    };
    window.addEventListener(RECORDS_CHANGED, handler);
    return () => window.removeEventListener(RECORDS_CHANGED, handler);
  }, [kind]);
}
