'use client';

import { useShell } from '@/components/shell/ShellContext';
import { NewsPageV1 } from '@/components/content/NewsPageV1';
import { NewsPageV2 } from '@/components/content/NewsPageV2';

/** News feed. Feature 035: current layout → NewsPageV1 (today's page); Studio 2.0 → NewsPageV2. */
export default function NewsFeedPage() {
  const { shell } = useShell();
  return shell === 'v2' ? <NewsPageV2 /> : <NewsPageV1 />;
}
