'use client';

import { useShell } from '@/components/shell/ShellContext';
import { EmergencyPageV1 } from '@/components/content/EmergencyPageV1';
import { EmergencyPageV2 } from '@/components/content/EmergencyPageV2';

/** Emergency. Feature 035: current layout → EmergencyPageV1 (today's page); Studio 2.0 → EmergencyPageV2. */
export default function EmergencyPage() {
  const { shell } = useShell();
  return shell === 'v2' ? <EmergencyPageV2 /> : <EmergencyPageV1 />;
}
