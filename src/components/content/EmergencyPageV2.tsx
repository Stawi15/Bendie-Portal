'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { friendlyError } from '@/lib/userFacingError';
import { useLatestRequest } from '@/lib/useLatestRequest';
import { useConfirm } from '@/contexts/ConfirmContext';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { StatusBadge } from '@/components/data/StatusBadge';
import { ReorderButtons } from '@/components/data/ReorderButtons';
import { useRecordParam } from '@/components/data/useRecordParam';
import { useDirtyGuard } from '@/components/form/DirtyGuard';
import { RightPanel } from '@/components/shell/RightPanel';
import { EmergencyContactInspector } from '@/components/entities/EmergencyContactInspector';
import { nextOrder, reorderWithin, saveOrder } from '@/lib/content/order';
import {
  SAVEABLE_CONTACT_TYPES,
  CONTACT_TYPE_ICON,
  CONTACT_TYPE_LABEL,
  IMAGE_REQUIRED,
  createEmergencyImage,
  deleteEmergencyImage,
  listEmergency,
  matchesContact,
  updateEmergencyImageCaption,
  type EmergencyContact,
  type EmergencyImage,
} from '@/lib/content/emergency';

/*
 * Feature 035 — Emergency in the Studio 2.0 layout: contacts as a table (search,
 * type filter, ↑/↓) with the contact inspector (`?contact=<id>|new`), and safety
 * images as a grid (add, caption, ↑/↓, delete).
 */

function TypeBadge({ type }: { type: string }) {
  return <StatusBadge.Neutral icon={CONTACT_TYPE_ICON[type] ?? 'call'}>{CONTACT_TYPE_LABEL(type)}</StatusBadge.Neutral>;
}

function ImageCard({
  img,
  canUp,
  canDown,
  onMove,
  onSaved,
  onDelete,
  disabled,
}: {
  img: EmergencyImage;
  canUp: boolean;
  canDown: boolean;
  onMove: (dir: 'up' | 'down') => void;
  onSaved: () => void;
  onDelete: () => void;
  disabled: boolean;
}) {
  const [caption, setCaption] = useState(img.caption ?? '');
  const [saving, setSaving] = useState(false);
  const changed = caption.trim() !== (img.caption ?? '');
  // An edited, unsaved caption is guarded like an inspector (review 035 #3).
  useDirtyGuard(changed && !saving);
  const save = async () => {
    setSaving(true);
    const { data, error } = await updateEmergencyImageCaption(supabase, img.id, caption);
    setSaving(false);
    if (error || !data?.length) return void toast.error(error ? friendlyError(error) : 'You don’t have permission to change this image.');
    toast.success('Caption saved');
    onSaved();
  };
  return (
    <li className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg overflow-hidden flex flex-col">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={img.image_url} alt={img.caption ?? 'Safety image'} className="w-full h-40 object-cover bg-surface-container-low" />
      <div className="p-3 space-y-2">
        <label className="label text-xs" htmlFor={`img-caption-${img.id}`}>
          Caption
        </label>
        <input id={`img-caption-${img.id}`} className="input text-sm" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Emergency evacuation map" />
        <div className="flex items-center gap-1">
          <ReorderButtons label={img.caption || 'safety image'} canUp={canUp} canDown={canDown} onMove={onMove} disabled={disabled} />
          {changed && (
            <button type="button" className="h-control px-3 rounded-ui-md text-sm font-medium text-primary hover:bg-primary/5" onClick={() => void save()} disabled={saving}>
              {saving ? 'Saving…' : 'Save caption'}
            </button>
          )}
          <button type="button" className="ml-auto h-control px-3 rounded-ui-md text-sm font-medium text-error hover:bg-error/5" onClick={onDelete}>
            Delete<span className="sr-only"> {img.caption || 'safety image'}</span>
          </button>
        </div>
      </div>
    </li>
  );
}

export function EmergencyPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const confirm = useConfirm();
  const startRequest = useLatestRequest();
  const record = useRecordParam('contact');
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [images, setImages] = useState<EmergencyImage[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [tab, setTab] = useState<'contacts' | 'images'>('contacts');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [moving, setMoving] = useState(false);
  const [newImage, setNewImage] = useState({ url: '', caption: '' });
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    const signal = startRequest();
    const [c, i] = await listEmergency(supabase, eventId, signal);
    if (signal.aborted) return;
    if (c.error) return setStatus((s) => (s === 'ready' ? s : 'error'));
    setContacts((c.data ?? []) as EmergencyContact[]);
    setImages((i.data ?? []) as EmergencyImage[]);
    setStatus('ready');
  }, [eventId, startRequest]);
  useEffect(() => {
    if (eventId) void load();
  }, [eventId, load]);

  const shown = useMemo(() => contacts.filter((c) => matchesContact(c, search, type)), [contacts, search, type]);
  const filtered = !!search.trim() || !!type;
  const resetFilters = () => {
    setSearch('');
    setType('');
  };

  const openId = record.openId;
  const openContact = openId && openId !== 'new' ? (contacts.find((c) => c.id === openId) ?? null) : null;
  const inspectorOpen = openId === 'new' || !!openContact;
  useEffect(() => {
    if (openId) setTab('contacts');
    if (status !== 'ready' || !openId || openId === 'new') return;
    if (!contacts.some((c) => c.id === openId)) {
      toast.error('That contact couldn’t be found.');
      record.clearUnknown();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, openId, contacts]);

  const moveIn = async (table: 'emergency_contacts' | 'emergency_images', rows: { id: string; display_order: number }[], id: string, dir: 'up' | 'down') => {
    const updates = reorderWithin(rows, id, dir);
    if (!updates.length) return;
    setMoving(true);
    const { error } = await saveOrder(supabase, table, updates);
    setMoving(false);
    if (error) toast.error(error);
    await load();
  };
  const pos = (rows: { id: string }[], id: string) => {
    const i = rows.findIndex((r) => r.id === id);
    return { canUp: i > 0, canDown: i < rows.length - 1 };
  };

  const addImage = async () => {
    if (!newImage.url.trim()) return void toast.error(IMAGE_REQUIRED);
    setAdding(true);
    const { error } = await createEmergencyImage(supabase, eventId, newImage.url, newImage.caption, nextOrder(images));
    setAdding(false);
    if (error) return void toast.error(friendlyError(error));
    toast.success('Image added');
    setNewImage({ url: '', caption: '' });
    await load();
  };
  const removeImage = async (img: EmergencyImage) => {
    if (!(await confirm({ message: 'Delete this image?', confirmLabel: 'Delete', destructive: true }))) return;
    const { error } = await deleteEmergencyImage(supabase, img.id);
    if (error) return void toast.error(friendlyError(error));
    toast.success('Deleted');
    await load();
  };

  const columns: DataTableColumn<EmergencyContact>[] = [
    { id: 'type', header: 'Type', className: 'w-[140px]', cell: (c) => <TypeBadge type={c.type} /> },
    { id: 'name', header: 'Name', cell: (c) => <span className="font-medium text-on-surface truncate block">{c.name}</span> },
    { id: 'phone', header: 'Phone', className: 'w-[18%]', cell: (c) => <span className="font-mono text-on-surface-variant">{c.phone}</span> },
    { id: 'location', header: 'Location', priority: 'secondary', className: 'w-[18%]', cell: (c) => <span className="text-on-surface-variant truncate block">{c.location || '—'}</span> },
    ...(!filtered
      ? [{ id: 'order', header: 'Order', className: 'w-[96px]', cell: (c: EmergencyContact) => <ReorderButtons label={c.name} {...pos(contacts, c.id)} onMove={(d) => void moveIn('emergency_contacts', contacts, c.id, d)} disabled={moving} /> }]
      : []),
  ];

  const tabButton = (key: 'contacts' | 'images', label: string) => (
    <button
      key={key}
      type="button"
      role="tab"
      aria-selected={tab === key}
      onClick={() => setTab(key)}
      className={`h-control px-4 rounded-ui-md text-sm font-medium ${tab === key ? 'bg-surface-container-lowest text-primary shadow-elev-1' : 'text-on-surface-variant hover:text-on-surface'}`}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <SectionHeader sectionKey="emergency" desc="Emergency contacts and safety information" />
        {tab === 'contacts' && (
          <button type="button" onClick={() => void record.open('new')} className="btn-primary">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>{' '}
            Add contact
          </button>
        )}
      </div>
      <div role="tablist" aria-label="Emergency information" className="inline-flex gap-1 p-1 rounded-ui-lg bg-surface-container-low mb-4">
        {tabButton('contacts', `Contacts (${contacts.length})`)}
        {tabButton('images', `Safety images (${images.length})`)}
      </div>

      {status === 'loading' ? (
        <DataTable.Loading />
      ) : status === 'error' ? (
        <DataTable.Error title="We couldn’t load the emergency information." onRetry={() => { setStatus('loading'); void load(); }} />
      ) : tab === 'contacts' ? (
        contacts.length === 0 ? (
          <DataTable.Empty icon="emergency" title="No emergency contacts yet">
            <p className="text-sm text-on-surface-variant mt-1">The numbers attendees see on the app’s Emergency screen.</p>
          </DataTable.Empty>
        ) : (
          <DataTable.Root
            data={shown}
            columns={columns}
            getRowId={(c) => c.id}
            onOpenRow={(c) => void record.open(c.id)}
            selectedRowId={openContact?.id ?? null}
            label="Emergency contacts"
            rowLabel={(c) => c.name}
            renderListItem={(c) => (
              <span className="flex items-center gap-3 min-w-0">
                <TypeBadge type={c.type} />
                <span className="min-w-0">
                  <span className="block font-medium text-sm text-on-surface truncate">{c.name}</span>
                  <span className="block text-xs font-mono text-on-surface-variant">{c.phone}</span>
                </span>
              </span>
            )}
          >
            <DataTable.Toolbar>
              <DataTable.Search value={search} onChange={setSearch} placeholder="Search name, phone, location…" label="Search contacts" />
              <DataTable.Filter label="Type" allLabel="All types" value={type} onChange={setType} options={SAVEABLE_CONTACT_TYPES.map((t) => ({ value: t, label: CONTACT_TYPE_LABEL(t) }))} />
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
        )
      ) : (
        <section aria-label="Safety images" className="space-y-4">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-4 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
            <div>
              <label className="label" htmlFor="new-image-url">
                Image URL (required)
              </label>
              <input id="new-image-url" className="input" value={newImage.url} onChange={(e) => setNewImage((n) => ({ ...n, url: e.target.value }))} placeholder="https://…" />
            </div>
            <div>
              <label className="label" htmlFor="new-image-caption">
                Caption
              </label>
              <input id="new-image-caption" className="input" value={newImage.caption} onChange={(e) => setNewImage((n) => ({ ...n, caption: e.target.value }))} placeholder="Emergency evacuation map" />
            </div>
            <button type="button" className="btn-primary" onClick={() => void addImage()} disabled={adding}>
              {adding ? 'Adding…' : 'Add image'}
            </button>
          </div>
          {images.length === 0 ? (
            <DataTable.Empty icon="image" title="No safety images yet">
              <p className="text-sm text-on-surface-variant mt-1">Maps and safety notices shown on the app’s Emergency screen.</p>
            </DataTable.Empty>
          ) : (
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {images.map((img) => (
                <ImageCard
                  key={`${img.id}-${img.caption ?? ''}`}
                  img={img}
                  {...pos(images, img.id)}
                  onMove={(d) => void moveIn('emergency_images', images, img.id, d)}
                  onSaved={() => void load()}
                  onDelete={() => void removeImage(img)}
                  disabled={moving}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      <RightPanel.Portal open={inspectorOpen} title={openId === 'new' ? 'New emergency contact' : 'Emergency contact'} onClose={() => void record.close()}>
        {inspectorOpen && (
          <>
            {openContact && !filtered && (
              <div className="flex items-center justify-between gap-2 mb-4 text-sm text-on-surface-variant">
                <span>Position in the list</span>
                <ReorderButtons label={openContact.name} {...pos(contacts, openContact.id)} onMove={(d) => void moveIn('emergency_contacts', contacts, openContact.id, d)} disabled={moving} />
              </div>
            )}
            <EmergencyContactInspector
              key={openId ?? 'none'}
              eventId={eventId}
              contact={openContact}
              contacts={contacts}
              onCancel={() => void record.close()}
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
