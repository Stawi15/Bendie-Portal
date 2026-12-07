'use client';

import { GuidedBuildProvider } from '@/components/shell/GuidedBuildContext';
import { StepHeader, useStepHeaderShown } from '@/components/shell/StepHeader';
import { ShellCanvas, ShellSidebar } from '@/components/shell/AppShell';
import { EventBreadcrumbs } from '@/components/shell/Breadcrumbs';
import { EventSidebar, EventSidebarMinimal } from '@/components/shell/EventSidebar';
import {
  EventContentGate,
  EventStepNav,
  EventWorkspaceDenied,
  EventWorkspaceLoading,
} from '@/components/shell/EventWorkspaceParts';
import type { EventWorkspace } from '@/lib/useEventWorkspace';
import { OVERVIEW_GROUP } from '@/lib/eventSectionMeta';
import { v2Section, v2Steps } from '@/lib/eventAreas';
import { FormPresentation } from '@/components/portal/FormModal';
import { CopilotProvider } from '@/components/copilot/CopilotProvider';
import { CopilotDrawer, CopilotLauncher } from '@/components/copilot/CopilotDrawer';
import { usePaletteEventSource } from '@/components/shell/CommandPalette';

/**
 * Feature 030 — the event workspace in the Studio 2.0 shell ("v2"). Renders
 * from the same `useEventWorkspace()` value as v1 and reuses the same content
 * gate, access screens and Previous/Next, so pages are gated identically.
 */
export function EventWorkspaceV2({
  ws,
  children,
}: {
  ws: EventWorkspace;
  children: React.ReactNode;
}) {
  const {
    currentEvent,
    eventId,
    workspaceAuthDenied,
    workspaceAuthPending,
  } = ws;

  // Feature 048d: the command palette lists this event's pages and searches its records.
  const paletteEvent = currentEvent?.id === eventId ? currentEvent : null;
  usePaletteEventSource(
    paletteEvent && ws.navSettled && !workspaceAuthPending && !workspaceAuthDenied
      ? { eventId, eventName: paletteEvent.name, sections: ws.visibleSections, sectionHref: ws.sectionHref, products: ws.moduleProducts.filter((p): p is 'bendie' | 'planner' => p === 'bendie' || p === 'planner') }
      : null
  );

  if (workspaceAuthPending || workspaceAuthDenied) {
    return (
      <>
        <ShellSidebar label="Event">
          <EventSidebarMinimal />
        </ShellSidebar>
        <ShellCanvas>
          {workspaceAuthPending ? <EventWorkspaceLoading /> : <EventWorkspaceDenied />}
        </ShellCanvas>
      </>
    );
  }

  const event = currentEvent?.id === eventId ? currentEvent : null;
  // Feature 039: Previous/Next in Studio 2.0 names, never landing on Theme Colours (part of App appearance).
  const journey = ws.groupedVisibleSections.filter((g) => g.group !== OVERVIEW_GROUP).flatMap((g) => g.sections);
  const steps = v2Steps(journey, ws.activeSectionKey, ws.previousStep, ws.nextStep);
  const stepWs = { ...ws, previousStep: steps.previous, nextStep: steps.next, journeyLabel: (s: Parameters<EventWorkspace['journeyLabel']>[0]) => ws.journeyLabel(v2Section(s)) };
  return (
    // Feature 060: one Guided build state for the sidebar and the page's step header.
    <GuidedBuildProvider ws={ws}>
      <ShellSidebar label="Event">
        <EventSidebar ws={ws} />
      </ShellSidebar>
      {/* Feature 036 — the Copilot prototype (shown only when switched on for this organisation). */}
      <CopilotProvider eventId={eventId}>
        <ShellCanvas
          breadcrumbs={
            <div className="flex items-start justify-between gap-3">
              <EventBreadcrumbs ws={ws} />
              <CopilotLauncher />
            </div>
          }
          footer={<PageStepNav ws={stepWs} />}
        >
          <h1 className="sr-only">{event?.name ?? 'Event'}</h1>
          {/* Feature 043: add/edit forms open in the side panel on every Studio 2.0 event page
              (Planner first; the remaining Bendie pages followed, review #3). Very wide tools stay dialogs. */}
          <FormPresentation mode="panel">
            {/* Feature 060: setup mode's step header (Guided build on, page in a step). */}
            <StepHeader />
            <EventContentGate ws={ws}>{children}</EventContentGate>
          </FormPresentation>
        </ShellCanvas>
        <CopilotDrawer eventName={event?.name ?? null} />
      </CopilotProvider>
    </GuidedBuildProvider>
  );
}

/** 060 review fix 1: the page footer's Previous/Next, hidden while the step header leads. */
function PageStepNav({ ws }: { ws: Parameters<typeof EventStepNav>[0]['ws'] }) {
  const stepHeader = useStepHeaderShown();
  return stepHeader ? null : <EventStepNav ws={ws} />;
}
