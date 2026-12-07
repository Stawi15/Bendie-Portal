'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ContextStrip } from '@/components/shell/ContextStrip';
import { useOrganization } from '@/contexts/OrganizationContext';
import { SHELL_ITEM, SHELL_ITEM_ACTIVE, SHELL_ITEM_IDLE } from '@/components/shell/OrgSidebar';
import { groupSectionsByArea, v2ActiveKey, v2ExtraSection, v2Sections } from '@/lib/eventAreas';
import type { EventWorkspace } from '@/lib/useEventWorkspace';
import { useAuth } from '@/contexts/AuthContext';
import { useProductEntitlement } from '@/contexts/AvailableProductsContext';
import { missingEventProduct, showProductTags } from '@/lib/productSwitchV2';
import { hiddenOptionalModules } from '@/lib/eventModules';
import { useGuided } from '@/components/shell/GuidedBuildContext';
import { GuidedBackToSteps, GuidedSteps, GuidedSwitch } from '@/components/shell/GuidedBuild';

/*
 * Feature 030 — Studio 2.0 event sidebar (spec US1): six areas, each listing
 * today's sections as a second level. Built ONLY from
 * `useEventWorkspace().visibleSections`, so availability, module choices and
 * paused products behave exactly as in the current layout. Any section is two
 * steps away: open its area, choose the page.
 */

const PLANNER_TAG = (
  <span className="shell-label ml-auto rounded-full bg-product-planner-bg text-product-planner-fg px-1.5 text-[10px] font-semibold">
    Planner
  </span>
);

function BackToOrganisation() {
  // Feature 053: names the organisation you go back to (the context strip no longer repeats it).
  const { organization } = useOrganization();
  const name = organization?.name ?? 'Organisation';
  return (
    <Link href="/portal/events" className={`${SHELL_ITEM} ${SHELL_ITEM_IDLE}`} title={`Back to ${name}`}>
      <span className="material-symbols-outlined text-[20px] flex-shrink-0" aria-hidden="true">
        arrow_back
      </span>
      <span className="shell-label truncate">{name}</span>
    </Link>
  );
}

/** Header only: used while access is resolving or denied. */
export function EventSidebarMinimal() {
  return (
    <div className="p-3">
      <BackToOrganisation />
    </div>
  );
}

export function EventSidebar({ ws }: { ws: EventWorkspace }) {
  const {
    activeSection,
    activeSectionKey,
    navSettled,
    visibleSections,
    sectionHref,
    moduleProducts,
    eventId,
  } = ws;
  const { areas, utilities } = useMemo(
    // Feature 039: Studio 2.0 names, with Theme Colours shown as part of App appearance.
    () => groupSectionsByArea(v2Sections(visibleSections)),
    [visibleSections]
  );
  // Feature 041: a Studio 2.0-only page (Everyone) opens its own area too.
  const currentArea = activeSection?.area ?? v2ExtraSection(activeSectionKey)?.area ?? null;

  // Feature 052: which product cues the event needs.
  const entitlement = useProductEntitlement();
  const tagProducts = showProductTags(moduleProducts);
  const missing = navSettled ? missingEventProduct(moduleProducts, entitlement.status === 'ready' ? entitlement.available : null) : null;
  // Feature 053: optional pages this event could turn on (its module choice hides them), offered
  // at the end of the menu so people who want more know where to find it.
  const event = ws.currentEvent?.id === eventId ? ws.currentEvent : null;
  const morePages = navSettled && moduleProducts.length > 0 ? hiddenOptionalModules(moduleProducts, event?.portal_setup_modules ?? null).length : 0;
  // Feature 053: the note can be dismissed for good (per person, event and product; this browser).
  const { user } = useAuth();
  const noteKey = missing && user?.id ? `bendie.missingProductNote.${user.id}.${eventId}.${missing}` : null;
  const [noteDismissed, setNoteDismissed] = useState(true);
  useEffect(() => {
    if (!noteKey) return;
    try {
      setNoteDismissed(window.localStorage.getItem(noteKey) === '1');
    } catch {
      setNoteDismissed(false);
    }
  }, [noteKey]);
  const dismissNote = () => {
    setNoteDismissed(true);
    if (!noteKey) return;
    try {
      window.localStorage.setItem(noteKey, '1');
    } catch {
      /* dismissed for this visit only */
    }
  };
  // Feature 048a: Guided build (steps from readiness) can replace the area menu.
  const guided = useGuided(); // 060: shared with the page's step header
  // The current area starts open; others open on demand (and stay open while you move around).
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(currentArea ? [currentArea] : [])
  );
  useEffect(() => {
    if (currentArea)
      setExpanded((prev) => (prev.has(currentArea) ? prev : new Set(prev).add(currentArea)));
  }, [currentArea]);
  const toggle = (area: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(area)) next.delete(area);
      else next.add(area);
      return next;
    });

  return (
    <>
      <div className="flex-shrink-0 p-3 space-y-3 border-b border-outline-variant">
        <BackToOrganisation />
        <div className="shell-expanded-only px-1">
          <ContextStrip ws={ws} />
        </div>
        {navSettled && <GuidedSwitch g={guided} />}
      </div>

      <nav
        aria-label="Event"
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar p-3"
      >
        {navSettled && guided.showSteps ? (
          <GuidedSteps g={guided} eventId={eventId} />
        ) : !navSettled ? (
          // Stable placeholder while availability resolves, never a list that changes under you.
          <div className="space-y-2" aria-busy="true" aria-label="Loading event pages">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-8 rounded-ui-md bg-surface-container-low animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {guided.on && <GuidedBackToSteps g={guided} />}
            <ul className="space-y-0.5">
              {areas.map((group) => {
                const open = expanded.has(group.area);
                const isCurrent = group.area === currentArea;
                const listId = `shell-area-${group.area}`;
                return (
                  <li key={group.area}>
                    <button
                      type="button"
                      onClick={() => toggle(group.area)}
                      aria-expanded={open}
                      aria-controls={listId}
                      className={`${SHELL_ITEM} w-full text-left ${isCurrent ? 'text-on-surface font-semibold' : SHELL_ITEM_IDLE}`}
                    >
                      <span
                        className={`material-symbols-outlined text-[20px] flex-shrink-0 ${isCurrent ? 'text-primary' : ''}`}
                        aria-hidden="true"
                      >
                        {group.icon}
                      </span>
                      <span className="shell-label truncate flex-1">{group.label}</span>
                      {isCurrent && <span className="sr-only">(current area)</span>}
                      <span
                        className={`shell-label material-symbols-outlined text-[18px] transition-transform duration-motion-fast ${open ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      >
                        expand_more
                      </span>
                    </button>
                    {open && (
                      <ul id={listId} className="shell-expanded-only mt-0.5 mb-1 space-y-0.5">
                        {group.sections.map((section) => {
                          const active = section.key === v2ActiveKey(activeSectionKey);
                          return (
                            <li key={section.key}>
                              <Link
                                href={sectionHref(section)}
                                aria-current={active ? 'page' : undefined}
                                className={`${SHELL_ITEM} pl-11 ${active ? SHELL_ITEM_ACTIVE : SHELL_ITEM_IDLE}`}
                              >
                                <span className="truncate">{section.label}</span>
                                {/* 052: tags only help when the event mixes both products. */}
                                {section.product === 'planner' && tagProducts && PLANNER_TAG}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
            {/* Feature 052: a product the organisation has but this event doesn't, said where its
                pages would be (instead of a top-bar switch that could only fail). */}
            {morePages > 0 && (
              <Link
                href={`/portal/events/${eventId}/modules`}
                className="shell-expanded-only mt-2 mx-1 flex items-center gap-2 h-control px-3 rounded-ui-md text-xs font-medium text-primary hover:bg-primary/5"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  add_circle
                </span>
                {morePages} more {morePages === 1 ? 'page' : 'pages'} you can turn on
              </Link>
            )}
            {missing && !noteDismissed && (
              <div className="shell-expanded-only mt-3 mx-1 flex items-start gap-2 rounded-ui-md bg-surface-container-low pl-3 pr-1 py-2 text-xs text-on-surface-variant">
                <span className="material-symbols-outlined text-[16px] text-status-info-fg flex-shrink-0 mt-0.5" aria-hidden="true">
                  info
                </span>
                <p className="min-w-0 flex-1 py-0.5">
                  <span className="block font-medium text-on-surface">{missing === 'planner' ? 'Bendie Planner' : 'The attendee app'} isn’t set up for this event</span>
                  A Stawi admin can add it from the organisation’s admin page.
                </p>
                {/* 053: dismissible, remembered per person, event and product (it's a one-time hint). */}
                <button
                  type="button"
                  onClick={dismissNote}
                  aria-label="Dismiss this note"
                  className="h-7 w-7 flex-shrink-0 inline-flex items-center justify-center rounded-ui-sm text-on-surface-variant hover:bg-on-surface/[0.06] hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            )}
          </>
        )}
      </nav>

      {navSettled && (utilities.length > 0 || moduleProducts.length > 0) && (
        <div className="flex-shrink-0 p-3 space-y-0.5 border-t border-outline-variant">
          {utilities.map((section) => {
            const active = section.key === v2ActiveKey(activeSectionKey);
            return (
              <Link
                key={section.key}
                href={sectionHref(section)}
                aria-current={active ? 'page' : undefined}
                title={section.label}
                className={`${SHELL_ITEM} ${active ? SHELL_ITEM_ACTIVE : SHELL_ITEM_IDLE}`}
              >
                <span
                  className="material-symbols-outlined text-[20px] flex-shrink-0"
                  aria-hidden="true"
                >
                  {section.icon}
                </span>
                <span className="shell-label truncate">{section.label}</span>
              </Link>
            );
          })}
          {moduleProducts.length > 0 && (
            // Feature 038: Studio 2.0 opens the Modules & visibility page (the current layout keeps the dialog).
            <Link
              href={`/portal/events/${eventId}/modules`}
              aria-current={activeSectionKey === 'modules' ? 'page' : undefined}
              title="Modules & visibility"
              className={`${SHELL_ITEM} ${activeSectionKey === 'modules' ? SHELL_ITEM_ACTIVE : SHELL_ITEM_IDLE}`}
            >
              <span
                className="material-symbols-outlined text-[20px] flex-shrink-0"
                aria-hidden="true"
              >
                tune
              </span>
              <span className="shell-label truncate">Modules & visibility</span>
            </Link>
          )}
        </div>
      )}
    </>
  );
}
