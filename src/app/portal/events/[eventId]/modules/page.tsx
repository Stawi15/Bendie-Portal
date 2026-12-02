'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useShell } from '@/components/shell/ShellContext';
import { ModulesVisibilityPageV2 } from '@/components/setup/ModulesVisibilityPageV2';

/**
 * Feature 038 — Modules & visibility. Studio 2.0 only; the current layout keeps the
 * Manage modules dialog and the Basics menu checkboxes (FR-001), so it just points there.
 */
export default function EventModulesPage() {
  const { shell } = useShell();
  const { eventId } = useParams<{ eventId: string }>();
  if (shell === 'v2') return <ModulesVisibilityPageV2 />;
  return (
    <div className="max-w-lg mx-auto text-center py-12">
      <p className="text-sm text-on-surface-variant">
        This page is part of Studio 2.0. In the current layout, use <span className="font-medium text-on-surface">Manage modules</span> in the event menu, and{' '}
        <Link href={`/portal/events/${eventId}/basics`} className="font-medium text-primary hover:underline">
          Basics
        </Link>{' '}
        for the attendee app menu.
      </p>
    </div>
  );
}
