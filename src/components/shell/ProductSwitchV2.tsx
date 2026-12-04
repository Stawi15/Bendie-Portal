'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { HeaderProductSwitcher } from '@/components/header/HeaderParts';
import { PRODUCT_LABEL } from '@/components/header/useHeaderModel';
import { useShellHeaderModel } from '@/components/shell/AppShell';
import { useNavigationGuard } from '@/components/form/DirtyGuard';
import { useEvent } from '@/contexts/EventContext';
import { isProductAvailableForEvent } from '@/lib/eventAuth';
import { resolveProductSwitchDestination, type ProductKey } from '@/lib/productNavigation';
import { switchPlace } from '@/lib/productSwitchV2';

/*
 * Feature 051 — the Bendie | Bendie Planner switch in the Studio 2.0 top bar (one place, every
 * page; the built-in icon menu on phones). It shows the product of the page you're on (Planner
 * pages → Bendie Planner, attendee-app pages → Bendie, event-wide pages → neither) and isn't
 * shown on the Home, whose own All / Bendie / Bendie Planner filter is the one control there.
 *
 * Inside an event, pressing a product the event doesn't have says so and why (HIG: "when a
 * command can't be carried out, say so and say why") instead of quietly leaving the event.
 * Every navigation goes through the unsaved-changes guard.
 */

type Notice = { product: ProductKey; eventName: string };

const WHAT_IT_ADDS: Record<ProductKey, string> = {
  planner: 'Bendie Planner adds participants, travel, logistics and the run of show to an event.',
  bendie: 'Bendie is the attendee app: agenda, speakers, content and attendee access for an event.',
};

export function ProductSwitchV2() {
  const m = useShellHeaderModel();
  const pathname = usePathname();
  const router = useRouter();
  const guard = useNavigationGuard();
  const { currentEvent } = useEvent();
  const place = switchPlace(pathname, m.breadcrumbProduct);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [checking, setChecking] = useState(false);

  // A notice belongs to the page it was shown on.
  useEffect(() => setNotice(null), [pathname]);

  if (place.onHome) return null;

  const onSwitch = async (target: ProductKey) => {
    if (target === place.product || checking) return;
    if (!place.eventId) {
      if (!(await guard.confirmLeave())) return;
      m.handleProductSwitch(target);
      return;
    }
    const event = currentEvent?.id === place.eventId ? currentEvent : null;
    if (!event) return;
    setChecking(true);
    let available = false;
    try {
      available = await isProductAvailableForEvent(event.id, event.organization_id, target);
    } finally {
      setChecking(false);
    }
    if (!available) {
      setNotice({ product: target, eventName: event.name });
      return;
    }
    if (!(await guard.confirmLeave())) return;
    router.push(resolveProductSwitchDestination({ location: 'event-workspace', targetProduct: target, eventId: event.id, eventSupportsTargetProduct: true }));
  };

  return (
    <div className="relative flex items-center gap-3 min-w-0" aria-busy={checking || undefined}>
      <HeaderProductSwitcher m={m} selected={place.product} onSwitch={(p) => void onSwitch(p)} />
      {notice && (
        <ProductNotice
          notice={notice}
          onClose={() => setNotice(null)}
          onGo={async () => {
            if (!(await guard.confirmLeave())) return;
            setNotice(null);
            router.push(`/portal/${notice.product}/events`);
          }}
        />
      )}
    </div>
  );
}

/** The "not set up for this event" explanation: under the switch; across the screen (16 px gutters) on phones. */
function ProductNotice({ notice, onClose, onGo }: { notice: Notice; onClose: () => void; onGo: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const label = PRODUCT_LABEL[notice.product];

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      className="fixed inset-x-4 top-[72px] z-40 p-4 bg-surface-container-lowest border border-outline-variant rounded-ui-lg shadow-elev-2 sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-96"
    >
      <p id={titleId} className="flex items-start gap-2 text-sm font-semibold text-on-surface">
        <span className="material-symbols-outlined text-[18px] text-status-info-fg flex-shrink-0" aria-hidden="true">
          info
        </span>
        <span>
          {label} isn’t set up for {notice.eventName}
        </span>
      </p>
      <p className="mt-1.5 text-sm text-on-surface-variant">
        {WHAT_IT_ADDS[notice.product]} A Stawi admin can add it to this event from the organisation’s admin page.
      </p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onClose}>
          Stay here
        </button>
        <button type="button" className="btn-primary" onClick={onGo}>
          Go to {notice.product === 'planner' ? 'Planner' : 'Bendie'} events
        </button>
      </div>
    </div>
  );
}
