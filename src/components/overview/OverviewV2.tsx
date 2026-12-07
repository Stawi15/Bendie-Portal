'use client';

import { useParams } from 'next/navigation';
import { useEvent } from '@/contexts/EventContext';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { PlannerProvisioningBanner } from '@/components/portal/PlannerProvisioningBanner';
import { ReadinessPanel } from '@/components/readiness/ReadinessPanel';
import { BriefCard } from '@/components/overview/BriefCard';
import { FinishPanel } from '@/components/overview/FinishPanel';

/**
 * Feature 034 — the event Overview in the Studio 2.0 layout: the Planner setup
 * banner (with Retry) and the readiness report. The current layout keeps
 * today's Dashboard (DashboardV1). Feature 056 adds "From your brief" for a new event.
 */
export function OverviewV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const { currentEvent } = useEvent();
  return (
    <div>
      <div className="mb-4">
        <SectionHeader sectionKey="dashboard" />
      </div>
      {currentEvent && (
        <div className="mb-4">
          <PlannerProvisioningBanner event={currentEvent} />
        </div>
      )}
      {/* Feature 060: the end of the guided journey (every step done, nothing blocking). */}
      <FinishPanel eventId={eventId} />
      {/* Feature 056: what else the brief this event was created from lists (this tab only). */}
      <BriefCard eventId={eventId} />
      <ReadinessPanel eventId={eventId} />
    </div>
  );
}
