'use client';

import { useShell } from '@/components/shell/ShellContext';
import { ExpoPageV1 } from '@/components/content/ExpoPageV1';
import { ExpoPageV2 } from '@/components/content/ExpoPageV2';

/** Expo directory. Feature 035: current layout → ExpoPageV1 (today's page); Studio 2.0 → ExpoPageV2. */
export default function ExpoDirectoryPage() {
  const { shell } = useShell();
  return shell === 'v2' ? <ExpoPageV2 /> : <ExpoPageV1 />;
}
