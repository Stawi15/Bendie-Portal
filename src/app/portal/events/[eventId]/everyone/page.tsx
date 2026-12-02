'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useShell } from '@/components/shell/ShellContext';
import { EveryonePageV2 } from '@/components/people/EveryonePageV2';

/** Feature 041 — Everyone. Studio 2.0 only; the current layout points to its People pages. */
export default function EventEveryonePage() {
  const { shell } = useShell();
  const { eventId } = useParams<{ eventId: string }>();
  if (shell === 'v2') return <EveryonePageV2 />;
  return (
    <div className="max-w-lg mx-auto text-center py-12">
      <p className="text-sm text-on-surface-variant">
        This page is part of Studio 2.0. In the current layout, use{' '}
        <Link href={`/portal/events/${eventId}/members`} className="font-medium text-primary hover:underline">
          Attendees & access
        </Link>{' '}
        and Participants.
      </p>
    </div>
  );
}
