'use client';

import { useOrganization } from '@/contexts/OrganizationContext';
import { DataTable } from '@/components/data/DataTable';
import { useOrgActivityLog } from '@/lib/org/useOrgActivityLog';
import { useOrgAdmin } from '@/lib/useWorkspaceRole';
import { ActivityPageV2 } from '@/components/org/ActivityPageV2';

/**
 * Feature 072: organisation Activity is for org admins and platform admins only (the database
 * enforces it). Everyone else gets a short note instead of an empty list, and no read is made.
 */
export default function OrganizationActivityLogPage() {
  const { organizationId, loading: orgLoading } = useOrganization();
  const { isOrgAdmin, loading } = useOrgAdmin(organizationId);

  if (orgLoading || loading) {
    return (
      <div aria-busy="true" aria-label="Loading activity">
        <div className="h-8 w-40 rounded-ui-md bg-surface-container-low animate-pulse mb-4" />
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-11 rounded-ui-md bg-surface-container-low animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!isOrgAdmin) {
    return (
      <div>
        <h1 className="font-headline-md text-headline-md text-on-surface mb-4">Activity</h1>
        <DataTable.Empty icon="lock" title="Only organisation admins can see this">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">Each event&apos;s own changes are on its Activity page.</p>
        </DataTable.Empty>
      </div>
    );
  }

  return <AdminActivity />;
}

/** Feature 047c: reads and state live in useOrgActivityLog (mounted for admins only). */
function AdminActivity() {
  const log = useOrgActivityLog();
  return <ActivityPageV2 log={log} />;
}
