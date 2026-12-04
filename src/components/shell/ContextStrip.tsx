'use client';

import { useOrganization } from '@/contexts/OrganizationContext';
import { useWorkspaceRole } from '@/lib/useWorkspaceRole';
import { roleWorthShowing, visibilityLines } from '@/lib/workspaceContext';
import type { EventWorkspace } from '@/lib/useEventWorkspace';

/*
 * Feature 030 — "where am I" for the event sidebar header (spec US2):
 * organisation › event, the products this event has (text chips, never colour
 * alone), who can see it in the attendee app, and the user's role. Read only.
 * Uses state the workspace already loaded, plus the cached role read.
 *
 * Feature 053: the organisation is named by the back link above (and the page breadcrumb), not
 * repeated here. The visibility sentence is always shown as plain text (developer feedback: no
 * status badge or ⓘ disclosure). The role shows only when it limits what someone can do.
 */

const PRODUCT_CHIPS = [
  {
    key: 'bendie',
    label: 'Attendee app',
    className: 'bg-product-bendie-bg text-product-bendie-fg',
    dot: 'bg-product-bendie-dot',
  },
  {
    key: 'planner',
    label: 'Planner',
    className: 'bg-product-planner-bg text-product-planner-fg',
    dot: 'bg-product-planner-dot',
  },
] as const;

export function ContextStrip({
  ws,
}: {
  ws: Pick<
    EventWorkspace,
    'currentEvent' | 'eventId' | 'loading' | 'productAvailability' | 'productAvailabilityChecked'
  >;
}) {

  const { organization } = useOrganization();
  const { currentEvent, eventId, loading, productAvailability, productAvailabilityChecked } = ws;
  const event = currentEvent?.id === eventId ? currentEvent : null;
  const role = useWorkspaceRole(organization?.id, eventId);
  const orgName = organization?.name ?? 'Organisation';
  const eventName = loading && !event ? 'Loading…' : (event?.name ?? 'Event');
  const hasPlanner = productAvailability.planner === true;

  const showRole = !role.loading && !!role.label && roleWorthShowing(role.label);

  return (
    <section aria-label="Event context" className="space-y-2 text-xs">
      <p
        className="text-base font-semibold text-on-surface leading-snug line-clamp-2"
        title={eventName}
      >
        <span className="sr-only">Event in {orgName}: </span>
        {eventName}
      </p>
      {productAvailabilityChecked && (
        <ul aria-label="Products on this event" className="flex flex-wrap gap-1.5">
          {PRODUCT_CHIPS.filter((c) => productAvailability[c.key] === true).map((c) => (
            <li
              key={c.key}
              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-medium ${c.className}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} aria-hidden="true" />
              {c.label}
            </li>
          ))}
        </ul>
      )}
      {/* 053 (developer feedback): the visibility sentence is always shown, as plain text; no badge or disclosure. */}
      {event && (
        <div className="text-on-surface-variant space-y-0.5">
          {visibilityLines(event.status, hasPlanner).map((line, i) => (
            <p key={i} className={i > 0 ? 'text-[11px]' : undefined}>
              {line}
            </p>
          ))}
        </div>
      )}
      {showRole && (
        <p className="text-on-surface-variant">
          <span className="font-medium text-on-surface">Your role:</span> {role.label}
        </p>
      )}
    </section>
  );
}
