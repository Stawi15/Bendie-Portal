'use client';

import { useShell } from '@/components/shell/ShellContext';
import { DashboardV1 } from '@/components/overview/DashboardV1';
import { OverviewV2 } from '@/components/overview/OverviewV2';

/**
 * Event Dashboard / Overview. Feature 034: a thin switch by layout — the current
 * layout renders DashboardV1 (today's page); the Studio 2.0 layout renders
 * OverviewV2 (the readiness report).
 */
export default function DashboardPage() {
  const { shell } = useShell();
  return shell === 'v2' ? <OverviewV2 /> : <DashboardV1 />;
}
