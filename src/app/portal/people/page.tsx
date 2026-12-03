'use client';

import { useState, useRef } from 'react';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useAuth } from '@/contexts/AuthContext';
import { useOrgPeople } from '@/lib/useOrgPeople';
import { useOrgEvents } from '@/lib/useOrgEvents';
import { OrgPeoplePanel, type OrgPersonRow } from '@/components/portal/OrgPeoplePanel';
import { AddPersonModal, ORG_ROLES } from '@/components/portal/AddPersonModal';
import { EditProfileModal } from '@/components/portal/EditProfileModal';
import { CsvImportModal } from '@/components/portal/CsvImportModal';
import { getField, type ColumnSpec, type RowResult } from '@/lib/csvImport';
import { supabase } from '@/lib/supabaseClient';
import { useConfirm } from '@/contexts/ConfirmContext';
import toast from 'react-hot-toast';
import { friendlyError } from '@/lib/userFacingError';
import { useShell } from '@/components/shell/ShellContext';
import { PeopleTabsV2 } from '@/components/org/PeopleTabsV2';
import { DataTable } from '@/components/data/DataTable';

type PersonCsvRow = {
  rowIndex: number;
  full_name: string | null;
  email: string;
  org_role: string;
  event_ids: string[];
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PEOPLE_CSV_COLUMNS: ColumnSpec[] = [
  { key: 'full_name', label: 'Full Name' },
  { key: 'email', label: 'Email', required: true },
  { key: 'org_role', label: `Org Role (${ORG_ROLES.join(', ')})` },
  { key: 'event_slugs', label: 'Event Slugs (comma-separated)' },
];

const PEOPLE_CSV_SAMPLES: Record<string, string>[] = [
  { full_name: 'Jane Smith', email: 'jane@example.com', org_role: 'member', event_slugs: 'stawi-escape-2026' },
  { full_name: 'David Otieno', email: 'david@example.com', org_role: 'attendee', event_slugs: '' },
];

export default function PeoplePage() {
  const { organizationId, loading: orgLoading } = useOrganization();
  const { user, profile, isGlobalAdmin } = useAuth();
  const { people, total, elevatedCount, loading, refetch } = useOrgPeople(organizationId, orgLoading);
  const { events } = useOrgEvents(organizationId, orgLoading);
  const confirm = useConfirm();
  // Feature 047b: in Studio 2.0, People and Teams are tabs of one area.
  const { shell } = useShell();
  const [addOpen, setAddOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [updatingAdminId, setUpdatingAdminId] = useState<string | null>(null);
  const [editingPerson, setEditingPerson] = useState<OrgPersonRow | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Populated once per import by beforeImportPeople, read per-row by importPersonRow.
  const emailToIdRef = useRef<Map<string, string>>(new Map());
  const createErrorsRef = useRef<Map<string, string>>(new Map());
  // Feature 017 (client owners/admins only): emails whose organisation membership this import just created.
  const newMembershipRef = useRef<Set<string>>(new Set());

  const filtered = people.filter((p) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (p.fullName ?? '').toLowerCase().includes(q) || (p.email ?? '').toLowerCase().includes(q);
  });

  const handleToggleAdmin = async (userId: string, newRole: 'admin' | 'attendee') => {
    setUpdatingAdminId(userId);
    const { error } = await supabase.from('profiles').update({ global_role: newRole }).eq('id', userId);
    if (error) {
      toast.error('Failed to update portal access');
      console.error(error);
    } else {
      toast.success(newRole === 'admin' ? 'User promoted to Admin' : 'Admin access revoked');
      refetch();
    }
    setUpdatingAdminId(null);
  };

  const handleRemovePerson = async (person: OrgPersonRow) => {
    if (!organizationId) return;
    const ok = await confirm({
      title: 'Remove from organisation?',
      message: `Remove ${person.fullName ?? person.email} from this organisation? This also removes their access to any events in this organisation.`,
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!ok) return;

    setRemovingId(person.userId);
    const { error: orgError } = await supabase
      .from('organization_members')
      .delete()
      .eq('organization_id', organizationId)
      .eq('user_id', person.userId);

    if (orgError) {
      toast.error(friendlyError(orgError));
      setRemovingId(null);
      return;
    }

    const { error: eventError } = await supabase
      .from('event_members')
      .delete()
      .eq('organization_id', organizationId)
      .eq('user_id', person.userId);

    if (eventError) {
      toast.error(`Removed from the organisation, but their event access couldn’t be removed: ${friendlyError(eventError)}`);
    } else {
      toast.success(`${person.fullName ?? person.email} removed from this organisation`);
    }

    setRemovingId(null);
    refetch();
  };

  const parsePersonCsvRow = (raw: Record<string, string>, rowIndex: number): RowResult<PersonCsvRow> => {
    const errors: string[] = [];

    const email = getField(raw, 'email').toLowerCase();
    if (!email) errors.push('email is required');
    else if (!EMAIL_RE.test(email)) errors.push('email is not a valid email address');

    const orgRoleRaw = getField(raw, 'org_role').toLowerCase();
    const orgRole = orgRoleRaw || 'member';
    if (orgRoleRaw && !ORG_ROLES.includes(orgRoleRaw)) {
      errors.push(`org_role must be one of: ${ORG_ROLES.join(', ')}`);
    }

    const eventIds: string[] = [];
    const slugsRaw = getField(raw, 'event_slugs');
    if (slugsRaw) {
      const slugs = slugsRaw.split(',').map((s) => s.trim()).filter(Boolean);
      for (const slug of slugs) {
        const match = events.find((e) => e.slug === slug);
        if (!match) errors.push(`Event slug "${slug}" not found`);
        else eventIds.push(match.id);
      }
    }

    const data: PersonCsvRow = {
      rowIndex,
      full_name: getField(raw, 'full_name') || null,
      email,
      org_role: orgRole,
      event_ids: eventIds,
    };

    return { rowIndex, raw, data: errors.length === 0 ? data : undefined, errors };
  };

  // Feature 017: client owners/admins resolve/create every row through the
  // org-scoped route, which also adds the organisation membership as 'member'
  // (FR-004/FR-017). Stawi keeps the bulk-create path below unchanged.
  const beforeImportPeopleAsOrgAdmin = async (rows: PersonCsvRow[]) => {
    if (!organizationId) return;
    for (let start = 0; start < rows.length; start += 500) {
      const chunk = rows.slice(start, start + 500);
      try {
        const res = await fetch(`/api/organizations/${organizationId}/people`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ people: chunk.map((r) => ({ email: r.email, fullName: r.full_name ?? '' })) }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          const message = res.status === 403 ? 'You do not have permission to add people to this organisation' : body.message ?? 'Failed to add people';
          for (const r of chunk) createErrorsRef.current.set(r.email, message);
          continue;
        }
        for (const result of body.results as Array<{ email: string; userId?: string; organization?: string; error?: string }>) {
          const key = result.email.toLowerCase();
          if (result.userId) {
            emailToIdRef.current.set(key, result.userId);
            if (result.organization === 'added') newMembershipRef.current.add(key);
          } else if (!emailToIdRef.current.has(key) && result.error !== 'duplicate') {
            createErrorsRef.current.set(key, result.error ?? 'Failed to create account');
          }
        }
      } catch (err) {
        console.error(err);
        for (const r of chunk) createErrorsRef.current.set(r.email, 'Failed to create account');
      }
    }
  };

  const beforeImportPeople = async (rows: PersonCsvRow[]) => {
    emailToIdRef.current = new Map();
    createErrorsRef.current = new Map();
    newMembershipRef.current = new Set();
    if (!isGlobalAdmin) {
      await beforeImportPeopleAsOrgAdmin(rows);
      return;
    }

    // Feature 027 (C1): the route resolves existing accounts and creates new ones (service role);
    // the browser can no longer look emails up in `profiles`. Chunked like the org-admin path.
    for (let start = 0; start < rows.length; start += 500) {
      const chunk = rows.slice(start, start + 500);
      try {
        const res = await fetch('/api/admin/bulk-create-users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ users: chunk.map((r) => ({ email: r.email, fullName: r.full_name ?? '' })) }),
        });
        const body = await res.json();
        if (!res.ok) {
          const message = body.error ?? 'Failed to create new accounts';
          for (const r of chunk) createErrorsRef.current.set(r.email, message);
          continue;
        }
        for (const result of body.results as Array<{ email: string; id?: string; error?: string }>) {
          const key = result.email.toLowerCase();
          if (result.id) emailToIdRef.current.set(key, result.id);
          else createErrorsRef.current.set(key, result.error ?? 'Failed to create account');
        }
      } catch (err) {
        console.error(err);
        for (const r of chunk) createErrorsRef.current.set(r.email, 'Failed to create account');
      }
    }
  };

  const importPersonRow = async (row: PersonCsvRow) => {
    const userId = emailToIdRef.current.get(row.email);
    if (!userId) {
      return { error: createErrorsRef.current.get(row.email) ?? 'Could not resolve or create this account' };
    }
    if (!organizationId) return { error: 'No organisation selected' };

    let notice: string | undefined;
    if (isGlobalAdmin) {
      const { error: orgError } = await supabase
        .from('organization_members')
        .insert({ organization_id: organizationId, user_id: userId, role: row.org_role });
      if (orgError && orgError.code !== '23505') {
        return { error: orgError.message };
      }
    } else if (row.org_role === 'owner' || row.org_role === 'admin') {
      // Only Stawi grants organisation owner/admin (FR-024); the membership stays 'member'.
      notice = 'Organisation role limited to Member — only Stawi can make someone an organisation admin';
    } else if (row.org_role !== 'member' && newMembershipRef.current.has(row.email)) {
      // The route created the membership as 'member'; apply the sheet's non-admin role to that new
      // membership only, so an existing person's role is never changed (same as before: insert-if-absent).
      const { data: changed, error: roleError } = await supabase
        .from('organization_members')
        .update({ role: row.org_role })
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .select('user_id');
      // RLS can filter the update to 0 rows without an error, so check a row actually changed.
      if (roleError || !changed?.length) notice = `Added as Member — the role "${row.org_role}" could not be applied`;
    } else if (row.org_role !== 'member') {
      // Already in the organisation: their existing role is kept (same as before — insert-if-absent),
      // but say so instead of reporting a silent success (/code-review #8).
      notice = `Already in the organisation — kept their existing role (the sheet's "${row.org_role}" was not applied)`;
    }

    for (const eventId of row.event_ids) {
      const { error: eventError } = await supabase
        .from('event_members')
        .insert({ event_id: eventId, user_id: userId, organization_id: organizationId, role: 'attendee' });
      if (eventError && eventError.code !== '23505') {
        return { error: `Added to organisation, but failed to add to an event: ${eventError.message}` };
      }
    }

    return { notice };
  };

  return (
    <div>
      {shell === 'v2' && <PeopleTabsV2 active="people" />}
      {shell === 'v2' ? (
        // Feature 047b: the Studio 2.0 header, matching the Teams tab (same actions).
        <>
          <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h1 className="font-headline-md text-headline-md text-on-surface">People</h1>
              <p className="text-body-sm font-body-sm text-on-surface-variant mt-1">
                {loading ? 'Loading…' : `${total ?? 0} people, ${elevatedCount ?? 0} organisation admins`}
              </p>
            </div>
            <span className="flex flex-wrap gap-2">
              <button type="button" className="btn-secondary" onClick={() => setCsvOpen(true)}>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  upload_file
                </span>
                Import spreadsheet
              </button>
              <button type="button" className="btn-primary" onClick={() => setAddOpen(true)}>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  person_add
                </span>
                Add Person
              </button>
            </span>
          </div>
          <div className="mb-3 flex">
            <DataTable.Search value={search} onChange={setSearch} placeholder="Search by name or email…" label="Search people" />
          </div>
        </>
      ) : (
        <>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-lg">
          <div>
            <h1 className="font-headline-lg text-headline-lg text-on-surface">People</h1>
            <p className="text-body-md font-body-md text-on-surface-variant mt-1">
              {loading ? 'Loading…' : `${total ?? 0} people, ${elevatedCount ?? 0} organisation admins`}
            </p>
          </div>
          <div className="flex gap-2 flex-shrink-0">
            <button
              onClick={() => setCsvOpen(true)}
              className="border border-outline-variant text-on-surface font-label-md text-label-md px-4 py-2.5 rounded-xl hover:bg-surface-container-low transition-all flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">upload_file</span> Import spreadsheet
            </button>
            <button
              onClick={() => setAddOpen(true)}
              className="bg-primary text-white font-label-md text-label-md px-6 py-2.5 rounded-xl hover:opacity-90 active:scale-95 transition-all flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">person_add</span> Add Person
            </button>
          </div>
        </div>

        <div className="mb-md max-w-sm">
          <input
            className="input"
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        </>
      )}

      <OrgPeoplePanel
        people={filtered}
        loading={loading}
        currentUserId={user?.id}
        // Feature 019 (FR-002): "Make Admin" sets platform-wide Stawi access — only Stawi sees it.
        onToggleAdmin={isGlobalAdmin ? handleToggleAdmin : undefined}
        updatingAdminId={updatingAdminId}
        organizationId={organizationId}
        events={events.map((e) => ({ id: e.id, name: e.name }))}
        onEditPerson={setEditingPerson}
        onRemovePerson={handleRemovePerson}
        removingId={removingId}
      />

      {organizationId && (
        <AddPersonModal
          open={addOpen}
          organizationId={organizationId}
          onClose={() => setAddOpen(false)}
          onAdded={refetch}
        />
      )}

      <EditProfileModal
        open={editingPerson !== null}
        userId={editingPerson?.userId ?? null}
        initial={{
          full_name: editingPerson?.fullName ?? '',
          // Feature 027: your own row always has your contact (from your sign-in), even when the list's doesn't.
          email: editingPerson?.email ?? (editingPerson?.userId === user?.id ? (profile?.email ?? '') : ''),
          phone: editingPerson?.phone ?? (editingPerson?.userId === user?.id ? (profile?.phone ?? '') : ''),
          job_title: editingPerson?.jobTitle ?? '',
          avatar_url: editingPerson?.avatarUrl ?? '',
          bio: editingPerson?.bio ?? '',
        }}
        onClose={() => setEditingPerson(null)}
        onSaved={refetch}
        contactUnavailable={!!editingPerson && editingPerson.contactLoaded === false && editingPerson.userId !== user?.id}
        organizationId={organizationId}
      />

      {organizationId && (
        <CsvImportModal<PersonCsvRow>
          open={csvOpen}
          onClose={() => setCsvOpen(false)}
          onImported={refetch}
          title="Import People"
          templateFilename="people-template.csv"
          columns={PEOPLE_CSV_COLUMNS}
          sampleRows={PEOPLE_CSV_SAMPLES}
          parseRow={parsePersonCsvRow}
          beforeImport={beforeImportPeople}
          importRow={importPersonRow}
        />
      )}
    </div>
  );
}
