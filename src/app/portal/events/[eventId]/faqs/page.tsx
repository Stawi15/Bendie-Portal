'use client';

import { useShell } from '@/components/shell/ShellContext';
import { FaqsPageV1 } from '@/components/content/FaqsPageV1';
import { FaqsPageV2 } from '@/components/content/FaqsPageV2';

/** FAQs. Feature 035: current layout → FaqsPageV1 (today's page); Studio 2.0 → FaqsPageV2. */
export default function FAQsPage() {
  const { shell } = useShell();
  return shell === 'v2' ? <FaqsPageV2 /> : <FaqsPageV1 />;
}
