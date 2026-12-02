'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useShell } from '@/components/shell/ShellContext';
import { TeamAccessPageV2 } from '@/components/people/TeamAccessPageV2';

/** Feature 042 — Team & access. Studio 2.0 only; the current layout keeps the panel on Planner Overview. */
export default function EventTeamAccessPage() {
  const { shell } = useShell();
  const { eventId } = useParams<{ eventId: string }>();
  if (shell === 'v2') return <TeamAccessPageV2 />;
  return (
    <div className="max-w-lg mx-auto text-center py-12">
      <p className="text-sm text-on-surface-variant">
        This page is part of Studio 2.0. In the current layout, Planner team access is on{' '}
        <Link href={`/portal/events/${eventId}/planner-overview?product=planner`} className="font-medium text-primary hover:underline">
          Planner Overview
        </Link>
        .
      </p>
    </div>
  );
}
