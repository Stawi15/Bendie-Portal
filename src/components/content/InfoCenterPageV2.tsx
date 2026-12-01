'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useLatestRequest } from '@/lib/useLatestRequest';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { Avatar } from '@/components/portal/Avatar';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { StatusBadge } from '@/components/data/StatusBadge';
import { ReorderButtons } from '@/components/data/ReorderButtons';
import { useRecordParam } from '@/components/data/useRecordParam';
import { RightPanel } from '@/components/shell/RightPanel';
import { WelcomeMessageCard } from '@/components/content/WelcomeMessageCard';
import { SupportContactInspector } from '@/components/entities/SupportContactInspector';
import { reorderWithin, saveOrder } from '@/lib/content/order';
import { groupOf, listSupportContacts, matchesSupport, type SupportContact } from '@/lib/content/infoCenter';

/*
 * Feature 035 — Info centre in the Studio 2.0 layout: the welcome message card and
 * the support contacts table (by group and saved order; search, group filter;
 * ↑/↓ within a group) with the contact inspector (`?contact=<id>|new`).
 */

function AccessBadge() {
  return <StatusBadge.Info icon="contact_phone">On access screen</StatusBadge.Info>;
}

export function InfoCenterPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const startRequest = useLatestRequest();
  const record = useRecordParam('contact');
  const [contacts, setContacts] = useState<SupportContact[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [moving, setMoving] = useState(false);

  const load = useCallback(async () => {
    const signal = startRequest();
    const { data, error } = await listSupportContacts(supabase, eventId).abortSignal(signal);
    if (signal.aborted) return;
    if (error) return setStatus((s) => (s === 'ready' ? s : 'error'));
    setContacts((data ?? []) as SupportContact[]);
    setStatus('ready');
  }, [eventId, startRequest]);
  useEffect(() => {
    if (eventId) void load();
  }, [eventId, load]);

  const groups = useMemo(() => Array.from(new Set(contacts.map(groupOf))), [contacts]);
  const shown = useMemo(() => contacts.filter((c) => matchesSupport(c, search, group)), [contacts, search, group]);
  const filtered = !!search.trim() || !!group;
  const inSavedOrder = !search.trim();
  const accessContact = contacts.find((c) => c.show_on_access_screen) ?? null;
  const resetFilters = () => {
    setSearch('');
    setGroup('');
  };

  const openId = record.openId;
  const openContact = openId && openId !== 'new' ? (contacts.find((c) => c.id === openId) ?? null) : null;
  const inspectorOpen = openId === 'new' || !!openContact;
  useEffect(() => {
    if (status !== 'ready' || !openId || openId === 'new') return;
    if (!contacts.some((c) => c.id === openId)) {
      toast.error('That contact couldn’t be found.');
      record.clearUnknown();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, openId, contacts]);

  const move = async (c: SupportContact, dir: 'up' | 'down') => {
    const updates = reorderWithin(contacts, c.id, dir, groupOf);
    if (!updates.length) return;
    setMoving(true);
    const { error } = await saveOrder(supabase, 'support_contacts', updates);
    setMoving(false);
    if (error) toast.error(error);
    await load();
  };
  const position = (c: SupportContact) => {
    const list = contacts.filter((x) => groupOf(x) === groupOf(c));
    const i = list.findIndex((x) => x.id === c.id);
    return { canUp: i > 0, canDown: i < list.length - 1 };
  };

  const columns: DataTableColumn<SupportContact>[] = [
    {
      id: 'name',
      header: 'Contact',
      cell: (c) => (
        <span className="flex items-center gap-3 min-w-0">
          <Avatar name={c.name} avatarUrl={c.avatar_url} size={32} />
          <span className="min-w-0">
            <span className="block font-medium text-on-surface truncate">{c.name}</span>
            <span className="block text-xs text-on-surface-variant truncate">{[c.email, c.phone].filter(Boolean).join(' · ') || '—'}</span>
          </span>
        </span>
      ),
    },
    { id: 'group', header: 'Group', className: 'w-[20%]', cell: (c) => <span className="text-on-surface-variant truncate block">{groupOf(c)}</span> },
    { id: 'access', header: 'Access screen', className: 'w-[170px]', cell: (c) => (c.show_on_access_screen ? <AccessBadge /> : <span className="sr-only">No</span>) },
    ...(inSavedOrder
      ? [{ id: 'order', header: 'Order', className: 'w-[96px]', cell: (c: SupportContact) => <ReorderButtons label={c.name} {...position(c)} onMove={(d) => void move(c, d)} disabled={moving} /> }]
      : []),
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <SectionHeader sectionKey="info-center" desc="The welcome message and support contacts available to attendees" />
        <button type="button" onClick={() => void record.open('new')} className="btn-primary">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>{' '}
          {group ? `Add to ${group}` : 'Add contact'}
        </button>
      </div>

      {eventId && <WelcomeMessageCard eventId={eventId} variant="v2" />}

      <h2 className="text-sm font-semibold text-on-surface mb-2">Support contacts</h2>
      {status === 'ready' && contacts.length > 0 && !accessContact && (
        <p role="status" className="mb-3 rounded-ui-md border border-status-info-border bg-status-info-bg text-status-info-fg text-xs p-3 flex gap-2">
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            info
          </span>
          <span>
            No contact is on the app’s access screen. People whose email isn’t registered will see “Contact Bendie support” (support@bendie.app). Open a contact
            and tick “Show on access screen” to choose who they reach.
          </span>
        </p>
      )}

      {status === 'loading' ? (
        <DataTable.Loading />
      ) : status === 'error' ? (
        <DataTable.Error title="We couldn’t load the support contacts." onRetry={() => { setStatus('loading'); void load(); }} />
      ) : contacts.length === 0 ? (
        <DataTable.Empty icon="info" title="No support contacts yet">
          <p className="text-sm text-on-surface-variant mt-1">The people attendees can contact from the app’s Info Center.</p>
        </DataTable.Empty>
      ) : (
        <DataTable.Root
          data={shown}
          columns={columns}
          getRowId={(c) => c.id}
          onOpenRow={(c) => void record.open(c.id)}
          selectedRowId={openContact?.id ?? null}
          label="Support contacts"
          rowLabel={(c) => c.name}
          renderListItem={(c) => (
            <span className="flex items-center gap-3 min-w-0">
              <Avatar name={c.name} avatarUrl={c.avatar_url} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-sm text-on-surface truncate">{c.name}</span>
                <span className="block text-xs text-on-surface-variant">{groupOf(c)}</span>
              </span>
              {c.show_on_access_screen && <AccessBadge />}
            </span>
          )}
        >
          <DataTable.Toolbar>
            <DataTable.Search value={search} onChange={setSearch} placeholder="Search name, email, phone…" label="Search contacts" />
            <DataTable.Filter label="Group" allLabel="All groups" value={group} onChange={setGroup} options={groups.map((g) => ({ value: g, label: g }))} />
            <DataTable.Reset active={filtered} onReset={resetFilters}>
              Reset filters
            </DataTable.Reset>
          </DataTable.Toolbar>
          {shown.length === 0 ? (
            <DataTable.Empty icon="search" title="No contacts match">
              <button type="button" onClick={resetFilters} className="btn-secondary mt-4">
                Reset filters
              </button>
            </DataTable.Empty>
          ) : (
            <DataTable.Body />
          )}
        </DataTable.Root>
      )}

      <RightPanel.Portal open={inspectorOpen} title={openId === 'new' ? 'New support contact' : 'Support contact'} onClose={() => void record.close()}>
        {inspectorOpen && (
          <>
            {openContact && inSavedOrder && (
              <div className="flex items-center justify-between gap-2 mb-4 text-sm text-on-surface-variant">
                <span>Position in “{groupOf(openContact)}”</span>
                <ReorderButtons label={openContact.name} {...position(openContact)} onMove={(d) => void move(openContact, d)} disabled={moving} />
              </div>
            )}
            <SupportContactInspector
              key={openId ?? 'none'}
              eventId={eventId}
              contact={openContact}
              contacts={contacts}
              defaultGroup={group && group !== 'General' ? group : undefined}
              onCancel={() => void record.close()}
              onRefresh={() => void load()}
              onSaved={async (id, wasNew) => {
                await load();
                if (wasNew) record.replaceWith(id);
              }}
              onDeleted={() => {
                const deletedId = openId;
                record.leave();
                setContacts((prev) => prev.filter((c) => c.id !== deletedId));
                void load();
              }}
            />
          </>
        )}
      </RightPanel.Portal>
    </div>
  );
}
