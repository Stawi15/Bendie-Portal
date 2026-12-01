'use client';

import { useShell } from '@/components/shell/ShellContext';
import { InfoCenterPageV1 } from '@/components/content/InfoCenterPageV1';
import { InfoCenterPageV2 } from '@/components/content/InfoCenterPageV2';

/** Info centre. Feature 035: current layout → InfoCenterPageV1 (today's page); Studio 2.0 → InfoCenterPageV2. */
export default function InfoCenterPage() {
  const { shell } = useShell();
  return shell === 'v2' ? <InfoCenterPageV2 /> : <InfoCenterPageV1 />;
}
