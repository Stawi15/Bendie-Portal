'use client';

import { useState, useEffect, useCallback } from 'react';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabaseClient';
import { emailsForUnnamed } from '@/lib/profileContacts';
import { type AuditEntry, extractSubjectId, tableHasSubject } from '@/lib/activityPresentation';

/**
 * Feature 047c — the organisation Activity page's reads and state, lifted verbatim from
 * `src/app/portal/activity-log/page.tsx` so the current page and the Studio 2.0 Activity share
 * them. One addition: `loadFailed`.
 */
export const PAGE_SIZE = 30;

export function useOrgActivityLog() {
  const { organizationId, loading: orgLoading } = useOrganization();
  const { isGlobalAdmin } = useAuth();
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [subjectNames, setSubjectNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [tableFilter, setTableFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [technicalOpenId, setTechnicalOpenId] = useState<string | null>(null);
  const [tables, setTables] = useState<string[]>([]);
  // 047c: lets Studio 2.0 show an error with a retry (the current page shows "No activity").
  const [loadFailed, setLoadFailed] = useState(false);

  const fetchData = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    let query = supabase
      .from('organization_audit_log')
      .select('id,table_name,action,row_id,diff,created_at,actor_user_id,profiles:actor_user_id(full_name,avatar_url)', { count: 'exact' })
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

    if (tableFilter !== 'all') query = query.eq('table_name', tableFilter);
    if (actionFilter !== 'all') query = query.eq('action', actionFilter);

    const { data, error, count } = await query;
    setLoadFailed(!!error);
    if (error) {
      console.error(error);
      setEntries([]);
      setSubjectNames({});
    } else {
      const fetched = (data as unknown as AuditEntry[]) ?? [];
      // Feature 027 (C1): an unnamed actor's email via get_profile_contact (Bendie's rule applies).
      const actorEmails = await emailsForUnnamed(supabase, fetched.map((e) => ({ id: e.actor_user_id, fullName: e.profiles?.full_name })));
      const rows = fetched.map((e) => ({
        ...e,
        profiles: e.profiles ? { ...e.profiles, email: (e.actor_user_id && actorEmails.get(e.actor_user_id)) || null } : null,
      }));
      setEntries(rows);
      setTotal(count ?? 0);
      if (data) {
        const uniqueTables = Array.from(new Set(rows.map((e) => e.table_name)));
        setTables((prev) => Array.from(new Set([...prev, ...uniqueTables])));
      }

      // Resolve subject names (e.g. "John Kamau" in "added John Kamau to
      // the organisation") for tables that have one — one small batch
      // lookup, not a per-row request.
      const subjectIds = Array.from(
        new Set(rows.filter((e) => tableHasSubject(e.table_name)).map((e) => extractSubjectId(e)).filter((id): id is string => !!id))
      );
      if (subjectIds.length > 0) {
        const { data: profileRows } = await supabase.from('profiles').select('id, full_name').in('id', subjectIds);
        const named = (profileRows as { id: string; full_name: string | null }[]) ?? [];
        const subjectEmails = await emailsForUnnamed(supabase, named.map((p) => ({ id: p.id, fullName: p.full_name })));
        const map: Record<string, string> = {};
        for (const p of named) {
          map[p.id] = p.full_name ?? subjectEmails.get(p.id) ?? 'Unknown person';
        }
        setSubjectNames(map);
      } else {
        setSubjectNames({});
      }
    }
    setLoading(false);
  }, [organizationId, page, tableFilter, actionFilter]);

  useEffect(() => {
    if (orgLoading) return;
    fetchData();
  }, [fetchData, orgLoading]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return { isGlobalAdmin, orgLoading, entries, subjectNames, loading, loadFailed, total, page, setPage, tableFilter, setTableFilter, actionFilter, setActionFilter, expandedId, setExpandedId, technicalOpenId, setTechnicalOpenId, tables, fetchData, totalPages };
}

export type OrgActivityLog = ReturnType<typeof useOrgActivityLog>;
