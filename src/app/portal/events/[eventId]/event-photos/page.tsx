'use client';

import { useShell } from '@/components/shell/ShellContext';
import { EventPhotosPageV1 } from '@/components/media/EventPhotosPageV1';
import { EventPhotosPageV2 } from '@/components/media/EventPhotosPageV2';

/** Event photos. Feature 037: current layout → EventPhotosPageV1 (today's page); Studio 2.0 → EventPhotosPageV2. */
export default function EventPhotosPage() {
  const { shell } = useShell();
  return shell === 'v2' ? <EventPhotosPageV2 /> : <EventPhotosPageV1 />;
}
