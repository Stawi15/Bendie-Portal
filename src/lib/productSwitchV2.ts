/**
 * Feature 051 — which product Studio 2.0's top-bar switch shows for a page (pure; tested in
 * productSwitchV2.test.ts). Event pages take the product of the page itself: Planner pages →
 * Bendie Planner, attendee-app pages → Bendie, event-wide pages → neither. Organisation pages
 * keep the route's product (`/portal/bendie/...`, `/portal/planner/...`); shared ones are neutral.
 */
import { EVENT_SECTIONS } from '@/lib/eventSectionMeta';
import { V2_EXTRA_SECTIONS } from '@/lib/eventAreas';
import type { ProductKey } from '@/lib/productNavigation';

/** Event pages about the whole event, whichever products it has. */
const EVENT_WIDE = new Set(['dashboard', 'everyone', 'activity-log', 'modules', 'bendie-planner']);

export function eventPageProduct(sectionKey: string | undefined): ProductKey | null {
  if (!sectionKey || EVENT_WIDE.has(sectionKey)) return null;
  const s = EVENT_SECTIONS.find((x) => x.key === sectionKey) ?? V2_EXTRA_SECTIONS.find((x) => x.key === sectionKey);
  return s?.product === 'planner' ? 'planner' : s?.product === 'bendie' ? 'bendie' : null;
}

const EVENT_PATH = /^\/portal\/events\/([^/]+)\/([^/?#]+)/;

export type SwitchPlace = { eventId: string | null; product: ProductKey | null; onHome: boolean };

/** Where the switch is and what it shows. `routeProduct` is the organisation route's product (useProduct). */
export function switchPlace(pathname: string, routeProduct: ProductKey | null): SwitchPlace {
  const path = pathname.replace(/\/+$/, '') || '/';
  const m = path.match(EVENT_PATH);
  if (m) return { eventId: m[1], product: eventPageProduct(m[2]), onHome: false };
  // The Home has its own All / Bendie / Bendie Planner filter (047a): one product control there.
  const onHome = path === '/portal' || path === '/portal/bendie' || path === '/portal/planner';
  return { eventId: null, product: onHome ? null : routeProduct, onHome };
}

/**
 * Feature 052 — a product the organisation has but this event doesn't (shown as a quiet note in
 * the event sidebar, where that product's pages would be). Null when there's nothing to say, or
 * while either side is still unknown.
 */
export function missingEventProduct(eventProducts: ProductKey[], orgHas: { bendie: boolean; planner: boolean } | null): ProductKey | null {
  if (!orgHas || eventProducts.length !== 1) return null;
  const other: ProductKey = eventProducts[0] === 'bendie' ? 'planner' : 'bendie';
  return orgHas[other] ? other : null;
}

/** Feature 052 — "Planner" tags on menu items only help when an event mixes both products. */
export const showProductTags = (eventProducts: ProductKey[]) => eventProducts.length > 1;
