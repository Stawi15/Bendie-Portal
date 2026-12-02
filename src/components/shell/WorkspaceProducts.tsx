'use client';

import { createContext, useContext } from 'react';
import type { ModuleProduct } from '@/lib/eventModules';
import type { EventSectionMeta } from '@/lib/eventSectionMeta';

/**
 * Feature 038 — the event's products and section links, handed from the event layout
 * (`useEventWorkspace`, the single source) to pages that need them (Modules & visibility),
 * so no page re-derives availability.
 */
export type WorkspaceProducts = {
  moduleProducts: ModuleProduct[];
  checked: boolean;
  sectionHref: (section: EventSectionMeta) => string;
};

const Ctx = createContext<WorkspaceProducts | null>(null);
export const WorkspaceProductsProvider = Ctx.Provider;

export function useWorkspaceProducts(): WorkspaceProducts | null {
  return useContext(Ctx);
}
