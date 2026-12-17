'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import * as Sentry from '@sentry/nextjs';
import { useOrganization } from '@/contexts/OrganizationContext';
import { pageTag, studioTags } from '@/lib/sentryScrub';

/** Feature 049c — keeps the Sentry tags current: organisation id and page (address without ids). No-op without a DSN. 071: no layout tag. */
export function SentryTags() {
  const { organizationId } = useOrganization();
  const pathname = usePathname();
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
    // The same scope as instrumentation-client's initialScope, so these updates win over the first values.
    Sentry.getCurrentScope().setTags({ ...studioTags(organizationId), studio_page: pageTag(pathname) });
  }, [organizationId, pathname]);
  return null;
}
