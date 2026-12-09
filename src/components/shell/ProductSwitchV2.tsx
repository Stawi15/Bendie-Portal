'use client';

import { usePathname } from 'next/navigation';
import { HeaderProductSwitcher } from '@/components/header/HeaderParts';
import { useShellHeaderModel } from '@/components/shell/AppShell';
import { useNavigationGuard } from '@/components/form/DirtyGuard';
import type { ProductKey } from '@/lib/productNavigation';
import { switchPlace } from '@/lib/productSwitchV2';

/*
 * Feature 051 — the Bendie | Bendie Planner switch in the Studio 2.0 top bar (the built-in icon
 * menu on phones), showing the route's product.
 *
 * Feature 052 — organisation pages only, where it scopes lists (Events, people pages). It isn't
 * shown on the Home (its own All / Bendie / Bendie Planner filter is the one control there) or
 * inside an event: the event sidebar lists both products' pages, the event's chips say which
 * products it has, page tags and the header line mark each page, and a product the event lacks
 * is explained in the sidebar (EventSidebar). Navigation goes through the unsaved-changes guard.
 */
export function ProductSwitchV2() {
  const m = useShellHeaderModel();
  const pathname = usePathname();
  const guard = useNavigationGuard();
  const place = switchPlace(pathname, m.breadcrumbProduct);

  if (place.onHome || place.eventId) return null;

  const onSwitch = async (target: ProductKey) => {
    if (target === place.product) return;
    if (!(await guard.confirmLeave())) return;
    m.handleProductSwitch(target);
  };

  return (
    <div data-tour="product-switch" className="relative flex items-center gap-3 min-w-0">
      <HeaderProductSwitcher m={m} selected={place.product} onSwitch={(p) => void onSwitch(p)} />
    </div>
  );
}
