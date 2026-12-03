'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { emailsForUnnamed } from '@/lib/profileContacts';
import { formatAuditAction } from '@/lib/portalLabels';
import { formatRelativeTime } from '@/lib/formatRelativeTime';
import type { ActivityEntry } from '@/components/portal/RecentActivityCard';

const ACTIVITY_DOT_CLASSES = ['bg-primary', 'bg-secondary', 'bg-surface-container-high'];

/**
 * Feature 047 — the organisation home's "Recent activity" read, moved verbatim from
 * OrganizationHome so the current home and the Studio 2.0 Home share it: the last 5
 * audit-log entries across the given events, with actor names (unnamed actors' emails
 * via get_profile_contact, Feature 027).
 */
export function useOrgActivity(events: { id: string }[], eventsLoading: boolean) {
  const [activityEntries, setActivityEntries] = useState<ActivityEntry[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);

  useEffect(() => {
    if (eventsLoading) return;
    const eventIds = events.map((e) => e.id);
    if (eventIds.length === 0) {
      setActivityEntries([]);
      setActivityLoading(false);
      return;
    }
    let cancelled = false;

    (async () => {
      setActivityLoading(true);
      const { data, error } = await supabase
        .from('event_content_audit_log')
        .select('id, table_name, action, created_at, actor_user_id, profiles:actor_user_id(full_name)')
        .in('event_id', eventIds)
        .order('created_at', { ascending: false })
        .limit(5);

      if (cancelled) return;
      if (error) {
        // Audit log table may not exist yet in every environment — fail quiet.
        if (error.code !== 'PGRST116' && error.code !== 'PGRST205') console.error(error);
        setActivityEntries([]);
        setActivityLoading(false);
        return;
      }

      type LogRow = {
        id: string;
        table_name: string;
        action: 'INSERT' | 'UPDATE' | 'DELETE';
        created_at: string;
        actor_user_id: string | null;
        profiles: { full_name: string | null } | null;
      };
      const logRows = (data as unknown as LogRow[]) ?? [];
      // Feature 027 (C1): an unnamed actor's email via get_profile_contact (Bendie's rule applies).
      const actorEmails = await emailsForUnnamed(supabase, logRows.map((r) => ({ id: r.actor_user_id, fullName: r.profiles?.full_name })));
      if (cancelled) return;

      setActivityEntries(
        logRows.map((row, i) => ({
          id: row.id,
          actorName: row.profiles?.full_name ?? (row.actor_user_id ? actorEmails.get(row.actor_user_id) : undefined) ?? 'Someone',
          description: formatAuditAction(row.table_name, row.action),
          timestamp: formatRelativeTime(row.created_at),
          dotClass: ACTIVITY_DOT_CLASSES[i % ACTIVITY_DOT_CLASSES.length],
        }))
      );
      setActivityLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [events, eventsLoading]);

  return { activityEntries, activityLoading };
}
