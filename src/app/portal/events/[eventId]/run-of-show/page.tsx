'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useShell } from '@/components/shell/ShellContext';
import { RunOfShowPageV2 } from '@/components/planner/RunOfShowPageV2';

/** Feature 046 — Run of show. Studio 2.0 only; the current layout keeps Agenda and Production. */
export default function EventRunOfShowPage() {
  const { shell } = useShell();
  const { eventId } = useParams<{ eventId: string }>();
  if (shell === 'v2') return <RunOfShowPageV2 />;
  return (
    <div className="max-w-lg mx-auto text-center py-12">
      <p className="text-sm text-on-surface-variant">
        This page is part of Studio 2.0. In the current layout, use the Planner{' '}
        <Link href={`/portal/events/${eventId}/planner-agenda?product=planner`} className="font-medium text-primary hover:underline">
          Agenda
        </Link>{' '}
        and Production pages.
      </p>
    </div>
  );
}
