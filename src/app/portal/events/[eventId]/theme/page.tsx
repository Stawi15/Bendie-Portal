'use client';

import { useShell } from '@/components/shell/ShellContext';
import { ThemePageV1 } from '@/components/setup/ThemePageV1';
import { AppAppearancePageV2 } from '@/components/setup/AppAppearancePageV2';

/** Feature 039: current layout → ThemePageV1 (today's page); Studio 2.0 → AppAppearance. */
export default function ThemePage() {
  const { shell } = useShell();
  return shell === 'v2' ? <AppAppearancePageV2 focus="colours" /> : <ThemePageV1 />;
}
