'use client';

import { useParams } from 'next/navigation';
import { useEvent } from '@/contexts/EventContext';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { PlannerProvisioningBanner } from '@/components/portal/PlannerProvisioningBanner';
import { ReadinessPanel } from '@/components/readiness/ReadinessPanel';

/**
 * Feature 034 — the event Overview in the Studio 2.0 layout: the Planner setup
 * banner (with Retry) and the readiness report. The current layout keeps
 * today's Dashboard (DashboardV1).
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
      <ReadinessPanel eventId={eventId} />
    </div>
  );
}
