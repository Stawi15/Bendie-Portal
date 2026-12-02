'use client';

import { useShell } from '@/components/shell/ShellContext';
import { FilesPageV1 } from '@/components/media/FilesPageV1';
import { FilesPageV2 } from '@/components/media/FilesPageV2';

/** Files. Feature 037: current layout → FilesPageV1 (today's page); Studio 2.0 → FilesPageV2. */
export default function EventFilesPage() {
  const { shell } = useShell();
  return shell === 'v2' ? <FilesPageV2 /> : <FilesPageV1 />;
}
