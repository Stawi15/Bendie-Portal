'use client';

import { useShell } from '@/components/shell/ShellContext';
import { TerminologyPageV1 } from '@/components/setup/TerminologyPageV1';
import { WordingPageV2 } from '@/components/setup/WordingPageV2';

/** Feature 039: current layout → TerminologyPageV1 (today's page); Studio 2.0 → Wording. */
export default function TerminologyPage() {
  const { shell } = useShell();
  return shell === 'v2' ? <WordingPageV2 /> : <TerminologyPageV1 />;
}
