'use client';

import { OrgHomeV2 } from '@/components/org/OrgHomeV2';
import { useProductGuard } from '@/lib/useProductGuard';
import { useProductEntitlement } from '@/contexts/AvailableProductsContext';
import { PausedProductNotice } from '@/components/portal/PausedProductNotice';
import { PortalLoadingSkeleton, PortalEntitlementError } from '@/components/portal/PortalLoadingSkeleton';

export default function PlannerHomePage() {
  useProductGuard('planner');
  const entitlement = useProductEntitlement();

  if (entitlement.status === 'loading') return <PortalLoadingSkeleton />;
  if (entitlement.status === 'error') return <PortalEntitlementError />;
  if (entitlement.states.planner === 'paused') return <PausedProductNotice product="planner" />;
  if (!entitlement.available.planner) return <PortalLoadingSkeleton />;

  // Feature 047a: the one Home, with this product preselected.
  return <OrgHomeV2 initialProduct="planner" />;
}
