'use client';

import { useOrgActivityLog } from '@/lib/org/useOrgActivityLog';
import { ActivityPageV2 } from '@/components/org/ActivityPageV2';

export default function OrganizationActivityLogPage() {
  // Feature 047c: reads and state live in useOrgActivityLog.
  const log = useOrgActivityLog();
  return <ActivityPageV2 log={log} />;
}
