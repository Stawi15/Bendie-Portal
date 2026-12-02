'use client';

import { useShell } from '@/components/shell/ShellContext';
import { BasicsPageV1 } from '@/components/setup/BasicsPageV1';
import { EventDetailsPageV2 } from '@/components/setup/EventDetailsPageV2';

/** Basics. Feature 038: current layout → BasicsPageV1 (today's page); Studio 2.0 → Event details. */
export default function BasicsPage() {
  const { shell } = useShell();
  return shell === 'v2' ? <EventDetailsPageV2 /> : <BasicsPageV1 />;
}
