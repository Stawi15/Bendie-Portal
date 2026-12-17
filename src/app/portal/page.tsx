'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useProductEntitlement } from '@/contexts/AvailableProductsContext';
import { resolveDefaultProduct } from '@/lib/productNavigation';
import { PortalLoadingSkeleton, PortalEntitlementError } from '@/components/portal/PortalLoadingSkeleton';
import { OrgHomeV2 } from '@/components/org/OrgHomeV2';

/**
 * Organisation Home. Feature 047a: one Home (OrgHomeV2) when the organisation has a
 * product; /portal/no-product when it has none. (Feature 006 redirected to a per-product
 * home; 071 removed that old-layout behaviour.)
 *
 * Corrected 2026-09-17 (/code-review finding F1, extended for consistency):
 * consumes the shared entitlement context instead of an independent fetch,
 * and never redirects on a failed lookup — a read error is not "no
 * entitlement" and must not be treated as one.
 */
export default function PortalRootPage() {
  const router = useRouter();
  const entitlement = useProductEntitlement();
  // Feature 047a: one Home (no per-product redirect); 071 made it the only behaviour.
  const hasProduct = entitlement.status === 'ready' && !!resolveDefaultProduct(entitlement.available);

  useEffect(() => {
    if (entitlement.status !== 'ready') return;
    if (!hasProduct) router.replace('/portal/no-product');
  }, [entitlement, router, hasProduct]);

  if (entitlement.status === 'error') return <PortalEntitlementError />;
  if (hasProduct) return <OrgHomeV2 />;
  return <PortalLoadingSkeleton />;
}
