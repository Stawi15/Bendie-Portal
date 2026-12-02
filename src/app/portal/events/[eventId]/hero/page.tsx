'use client';

import { useShell } from '@/components/shell/ShellContext';
import { HeroPageV1 } from '@/components/setup/HeroPageV1';
import { AppAppearancePageV2 } from '@/components/setup/AppAppearancePageV2';

/** Feature 039: current layout → HeroPageV1 (today's page); Studio 2.0 → AppAppearance. */
export default function HeroPage() {
  const { shell } = useShell();
  return shell === 'v2' ? <AppAppearancePageV2 /> : <HeroPageV1 />;
}
