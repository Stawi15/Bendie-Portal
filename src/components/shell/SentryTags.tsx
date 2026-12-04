'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import * as Sentry from '@sentry/nextjs';
import { useShell } from '@/components/shell/ShellContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import { pageTag, studioTags } from '@/lib/sentryScrub';

/** Feature 049c — keeps the Sentry tags current: layout (v1/v2) and organisation id. Also the page (address without ids). No-op without a DSN. */
export function SentryTags() {
  const { shell } = useShell();
  const { organizationId } = useOrganization();
  const pathname = usePathname();
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
    // The same scope as instrumentation-client's initialScope, so these updates win over the first values.
    Sentry.getCurrentScope().setTags({ ...studioTags(shell, organizationId), studio_page: pageTag(pathname) });
  }, [shell, organizationId, pathname]);
  return null;
}
