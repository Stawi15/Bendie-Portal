'use client';

import { useMemo } from 'react';
import { useEventWorkspace } from '@/lib/useEventWorkspace';
import { EventWorkspaceV2 } from '@/components/shell/EventWorkspaceV2';
import { WorkspaceProductsProvider } from '@/components/shell/WorkspaceProducts';

/**
 * Event workspace layout. Feature 030 split it into logic (`useEventWorkspace`,
 * the single source of availability/redirect decisions) and rendering
 * (`EventWorkspaceV2`). Feature 071 removed the old layout's workspace.
 */
export default function EventLayout({ children }: { children: React.ReactNode }) {
  const ws = useEventWorkspace();
  // Feature 038: products and section links for pages such as Modules & visibility.
  const productsKey = ws.moduleProducts.join(',');
  const { productAvailabilityChecked: checked, sectionHref, moduleProducts } = ws;
  const products = useMemo(
    () => ({ moduleProducts, checked, sectionHref }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- productsKey is the stable-by-value form of moduleProducts
    [productsKey, checked, sectionHref]
  );
  return (
    <WorkspaceProductsProvider value={products}>
      <EventWorkspaceV2 ws={ws}>{children}</EventWorkspaceV2>
    </WorkspaceProductsProvider>
  );
}
