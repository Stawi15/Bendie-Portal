'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useWorkspaceRole } from '@/lib/useWorkspaceRole';
import { roleWorthShowing, statusWord, visibilityLines } from '@/lib/workspaceContext';
import { StatusBadge } from '@/components/data/StatusBadge';
import type { EventWorkspace } from '@/lib/useEventWorkspace';

/*
 * Feature 030 — "where am I" for the event sidebar header (spec US2):
 * organisation › event, the products this event has (text chips, never colour
 * alone), who can see it in the attendee app, and the user's role. Read only.
 * Uses state the workspace already loaded, plus the cached role read.
 *
 * Feature 053 (developer-approved review): scanned on every page, so it shows only what's needed
 * every time: the event name, its products, and its status as one word. The full visibility
 * sentences and the role sit behind an ⓘ disclosure; the role also shows when it limits you.
 * The organisation is named by the back link above (and the page breadcrumb), not repeated here.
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
  modulesHref,
}: {
  ws: Pick<
    EventWorkspace,
    'currentEvent' | 'eventId' | 'loading' | 'productAvailability' | 'productAvailabilityChecked'
  >;
  /** Where visibility is changed (Modules & visibility), when this person has that page. */
  modulesHref?: string;
}) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const { organization } = useOrganization();
  const { currentEvent, eventId, loading, productAvailability, productAvailabilityChecked } = ws;
  const event = currentEvent?.id === eventId ? currentEvent : null;
  const role = useWorkspaceRole(organization?.id, eventId);
  const orgName = organization?.name ?? 'Organisation';
  const eventName = loading && !event ? 'Loading…' : (event?.name ?? 'Event');
  const hasPlanner = productAvailability.planner === true;

  const word = event ? statusWord(event.status) : null;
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
      <div className="flex flex-wrap items-center gap-1.5">
        {productAvailabilityChecked && (
          <ul aria-label="Products on this event" className="contents">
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
        {word &&
          (word.tone === 'done' ? (
            <StatusBadge.Done icon="public">{word.label}</StatusBadge.Done>
          ) : (
            <StatusBadge.Neutral icon={word.label === 'Draft' ? 'edit_note' : 'event_busy'}>{word.label}</StatusBadge.Neutral>
          ))}
        {event && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailsId}
            aria-label="Who can see this event, and your role"
            onClick={() => setOpen((v) => !v)}
            className={`h-6 w-6 inline-flex items-center justify-center rounded-full text-on-surface-variant hover:bg-on-surface/[0.06] hover:text-on-surface ${open ? 'bg-on-surface/[0.06] text-on-surface' : ''}`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              info
            </span>
          </button>
        )}
      </div>
      {showRole && !open && (
        <p className="text-on-surface-variant">
          <span className="font-medium text-on-surface">Your role:</span> {role.label}
        </p>
      )}
      {event && open && (
        <div id={detailsId} className="rounded-ui-md bg-surface-container-low px-3 py-2.5 space-y-1.5 text-on-surface-variant">
          {visibilityLines(event.status, hasPlanner).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
          <p>
            <span className="font-medium text-on-surface">Your role:</span>{' '}
            {role.loading ? <span className="inline-block h-3 w-20 align-middle rounded bg-surface-container animate-pulse" /> : role.label}
          </p>
          {modulesHref && (
            <Link href={modulesHref} className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline">
              Change in Modules &amp; visibility
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
