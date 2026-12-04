'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';
import { useShell } from '@/components/shell/ShellContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import { studioTags } from '@/lib/sentryScrub';

/** Feature 049c — keeps the Sentry tags current: layout (v1/v2) and organisation id. No-op without a DSN. */
export function SentryTags() {
  const { shell } = useShell();
  const { organizationId } = useOrganization();
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
    Sentry.setTags(studioTags(shell, organizationId));
  }, [shell, organizationId]);
  return null;
}
