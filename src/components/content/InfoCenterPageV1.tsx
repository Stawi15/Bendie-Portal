'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { Avatar } from '@/components/portal/Avatar';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { FormModal } from '@/components/portal/FormModal';
import { useConfirm } from '@/contexts/ConfirmContext';
import toast from 'react-hot-toast';
import { friendlyError } from '@/lib/userFacingError';
import { WelcomeMessageCard } from '@/components/content/WelcomeMessageCard';
import { ACCESS_NEEDS_REACH, deleteSupportContact, listSupportContacts, saveSupportContact, type SupportContact } from '@/lib/content/infoCenter';

/* Feature 035 — the Info centre page in the current layout (v1): today's page, moved from
 * the route unchanged apart from its data calls and sequences (src/lib/content/infoCenter.ts). */

type Contact = SupportContact;

type ContactForm = {
  name: string;
  email: string;
  phone: string;
  avatar_url: string;
  contact_group: string;
  display_order: string;
  /** Feature 025: the one contact shown on the app's "Contact Organizer" alert, before sign-in. */
  show_on_access_screen: boolean;
};

const EMPTY: ContactForm = { name: '', email: '', phone: '', avatar_url: '', contact_group: '', display_order: '0', show_on_access_screen: false };

export function InfoCenterPageV1() {
  const { eventId } = useParams<{ eventId: string }>();
  const confirm = useConfirm();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ContactForm>(EMPTY);
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    const { data, error } = await listSupportContacts(supabase, eventId);
    if (error) toast.error('Failed to load contacts');
    else setContacts(data ?? []);
    setLoading(false);
  };

  useEffect(() => { if (eventId) fetchData(); }, [eventId]);

  const groups = Array.from(new Set(contacts.map(c => c.contact_group ?? 'General')));

  const openAdd = (group?: string) => {
    setEditing(null);
    setForm({ ...EMPTY, contact_group: group ?? '', display_order: contacts.length.toString() });
    setShowForm(true);
  };

  const openEdit = (c: Contact) => {
    setEditing(c);
    setForm({ name: c.name, email: c.email ?? '', phone: c.phone ?? '', avatar_url: c.avatar_url ?? '', contact_group: c.contact_group ?? '', display_order: c.display_order.toString(), show_on_access_screen: c.show_on_access_screen });
    setShowForm(true);
  };

  const set = (f: keyof ContactForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(prev => ({ ...prev, [f]: e.target.value }));

  const accessContact = contacts.find((c) => c.show_on_access_screen) ?? null;

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Name is required'); return; }
    // Feature 025 (FR-003): the app's Call/Email buttons need at least one of these.
    if (form.show_on_access_screen && !form.phone.trim() && !form.email.trim()) {
      toast.error(ACCESS_NEEDS_REACH);
      return;
    }
    // FR-004: at most one per event — confirm replacing the current one.
    const replacing = form.show_on_access_screen && accessContact && accessContact.id !== editing?.id ? accessContact : null;
    if (replacing && !(await confirm({
      title: 'Replace the Contact Organizer contact?',
      message: `${form.name.trim()} will replace ${replacing.name} on the app's access screen. ${replacing.name} will no longer be shown there.`,
      confirmLabel: 'Replace',
    }))) return;

    setSaving(true);
    const result = await saveSupportContact(
      supabase,
      { eventId, editingId: editing?.id ?? null, form, displayOrder: parseInt(form.display_order) || 0, replacing },
      (e) => friendlyError(e as Parameters<typeof friendlyError>[0])
    );

    if (!result.ok) {
      toast.error(result.message);
      if (result.refresh) fetchData();
    } else {
      toast.success(editing ? 'Contact updated' : 'Contact added');
      setShowForm(false);
      fetchData();
    }
    setSaving(false);
  };

  const handleDelete = async (id: string, name: string) => {
    if (!(await confirm({ message: `Delete "${name}"?`, confirmLabel: 'Delete', destructive: true }))) return;
    const { error } = await deleteSupportContact(supabase, id);
    if (error) toast.error(friendlyError(error)); else { toast.success('Deleted'); fetchData(); }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <SectionHeader sectionKey="info-center" desc="Support contacts available to attendees" />
        <button onClick={() => openAdd()} className="btn-primary flex-shrink-0">
          <span className="material-symbols-outlined text-[18px]">add</span> Add Contact
        </button>
      </div>

      {eventId && <WelcomeMessageCard eventId={eventId} />}

      <FormModal open={showForm} onClose={() => setShowForm(false)} title={editing ? 'Edit Contact' : 'New Contact'}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="label">Full Name *</label>
              <input className="input" value={form.name} onChange={set('name')} placeholder="Support Team" />
            </div>
            <div>
              <label className="label">Email</label>
              <input type="email" className="input" value={form.email} onChange={set('email')} placeholder="support@event.com" />
            </div>
            <div>
              <label className="label">Phone</label>
              <input className="input" value={form.phone} onChange={set('phone')} placeholder="+27 11 000 0000" />
            </div>
            <div>
              <label className="label">Group</label>
              <input className="input" value={form.contact_group} onChange={set('contact_group')} placeholder="Registration" list="group-opts" />
              <datalist id="group-opts">
                {groups.map(g => <option key={g} value={g} />)}
              </datalist>
            </div>
            <div>
              <label className="label">Display Order</label>
              <input type="number" className="input" value={form.display_order} onChange={set('display_order')} min={0} />
            </div>
            <div className="sm:col-span-2 rounded-xl border border-outline-variant p-3 space-y-2">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5 w-4 h-4 accent-primary"
                  checked={form.show_on_access_screen}
                  onChange={(e) => setForm((prev) => ({ ...prev, show_on_access_screen: e.target.checked }))}
                />
                <span>
                  <span className="text-sm font-medium text-on-surface">Show on access screen (Contact Organizer)</span>
                  <span className="block text-xs text-on-surface-variant">
                    Who people reach when they tap <span className="font-medium">Contact Organizer</span> in the app because their email isn&apos;t registered. One contact per event.
                  </span>
                </span>
              </label>
              {form.show_on_access_screen && (
                <div className="rounded-xl border border-tertiary-container bg-tertiary-fixed/40 p-3 text-xs text-on-tertiary-fixed-variant flex gap-2" role="note">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">public</span>
                  <span>
                    This contact&apos;s <span className="font-semibold">name, phone, email and group become visible to anyone with the event&apos;s link</span>, before they sign in. Use a team or event line, not a personal number or a hotel desk.
                    {accessContact && accessContact.id !== editing?.id && <> It will replace <span className="font-semibold">{accessContact.name}</span>.</>}
                  </span>
                </div>
              )}
            </div>
            <div className="sm:col-span-2">
              <label className="label">Avatar URL</label>
              <input className="input" value={form.avatar_url} onChange={set('avatar_url')} placeholder="https://..." />
              {form.avatar_url && (
                <div className="mt-2">
                  <Avatar name={form.name} avatarUrl={form.avatar_url} size={40} />
                </div>
              )}
            </div>
          </div>
          <div className="flex gap-3 mt-4 pt-4 border-t border-outline-variant">
            <button onClick={handleSave} disabled={saving} className="btn-primary">{saving ? 'Saving...' : editing ? 'Update' : 'Add Contact'}</button>
            <button onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
          </div>
      </FormModal>

      {loading ? (
        <div className="animate-pulse space-y-3">{[1,2,3].map(i => <div key={i} className="h-16 bg-surface-container-low rounded-[20px]" />)}</div>
      ) : contacts.length === 0 ? (
        <div className="text-center py-10 bg-white border border-[#E4EAF0] rounded-[20px] panel-shadow">
          <p className="material-symbols-outlined text-5xl text-on-surface-variant/30 mb-3">info</p>
          <p className="text-on-surface-variant">No support contacts yet.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {!accessContact && (
            <div className="rounded-xl border border-tertiary-container bg-tertiary-fixed/40 p-3 text-xs text-on-tertiary-fixed-variant flex gap-2" role="status">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">info</span>
              <span>
                No contact is on the app&apos;s access screen. People whose email isn&apos;t registered will see <span className="font-semibold">Contact Bendie support</span> (support@bendie.app). Edit a contact and tick <span className="font-semibold">Show on access screen</span> to choose who they reach.
              </span>
            </div>
          )}
          {groups.map(group => (
            <div key={group}>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">{group}</h3>
                <button onClick={() => openAdd(group)} className="text-xs text-primary hover:opacity-80 font-medium">+ Add to group</button>
              </div>
              <div className="space-y-2">
                {contacts.filter(c => (c.contact_group ?? 'General') === group).map(c => (
                  <div key={c.id} className="flex items-center gap-4 bg-white border border-[#E4EAF0] rounded-[20px] panel-shadow p-4">
                    <Avatar name={c.name} avatarUrl={c.avatar_url} size={40} />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-on-surface truncate flex items-center gap-2">
                        <span className="truncate">{c.name}</span>
                        {c.show_on_access_screen && (
                          <span className="flex-shrink-0 inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary text-[11px] font-medium px-2 py-0.5" title="Shown on the app's access screen (Contact Organizer)">
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">contact_phone</span> Shown on access screen
                          </span>
                        )}
                      </p>
                      <p className="text-sm text-on-surface-variant truncate">{[c.email, c.phone].filter(Boolean).join(' · ')}</p>
                    </div>
                    <div className="flex gap-1 sm:gap-2 flex-shrink-0">
                      <button onClick={() => openEdit(c)} title="Edit" className="text-sm text-primary hover:opacity-80 font-medium px-2 py-1 rounded-lg hover:bg-primary/5">
                        <span className="hidden sm:inline">Edit</span>
                        <span className="material-symbols-outlined text-[16px] sm:hidden">edit</span>
                      </button>
                      <button onClick={() => handleDelete(c.id, c.name)} title="Delete" className="text-sm text-error hover:opacity-80 font-medium px-2 py-1 rounded-lg hover:bg-error/5">
                        <span className="hidden sm:inline">Delete</span>
                        <span className="material-symbols-outlined text-[16px] sm:hidden">delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
