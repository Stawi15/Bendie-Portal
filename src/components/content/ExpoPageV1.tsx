'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { useEvent } from '@/contexts/EventContext';
import { useConfirm } from '@/contexts/ConfirmContext';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { EmptyState } from '@/components/portal/EmptyState';
import { FormModal } from '@/components/portal/FormModal';
import { ImageField } from '@/components/portal/ImageField';
import { TagInput } from '@/components/portal/TagInput';
import { AssetPickerModal } from '@/components/portal/AssetPickerModal';
import { CsvImportModal } from '@/components/portal/CsvImportModal';
import toast from 'react-hot-toast';
import { friendlyError } from '@/lib/userFacingError';
import {
  EMPTY_EXPO,
  EXPO_CSV_COLUMNS,
  EXPO_CSV_SAMPLES,
  createExpo,
  deleteExpo,
  expoToInput,
  importExpoRow as importExpo,
  listExpo,
  parseExpoCsvRow,
  updateExpo,
  validateExpo,
  type ExpoCsvRow,
  type ExpoInput,
  type ExpoSpace as ExpoSpaceRow,
} from '@/lib/content/expo';

/* Feature 035 — the Expo page in the current layout (v1): today's page, moved from the
 * route unchanged apart from its data calls and rules (src/lib/content/expo.ts). */

type ExpoSpace = ExpoSpaceRow;
type ExpoForm = ExpoInput;
const EMPTY_FORM: ExpoForm = EMPTY_EXPO;

export function ExpoPageV1() {
  const { eventId } = useParams<{ eventId: string }>();
  const { currentEvent } = useEvent();
  const confirm = useConfirm();

  const [spaces, setSpaces] = useState<ExpoSpace[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<ExpoSpace | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ExpoForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [csvOpen, setCsvOpen] = useState(false);

  const fetchData = async () => {
    const { data, error } = await listExpo(supabase, eventId);
    if (error) toast.error('Failed to load expo directory');
    else setSpaces(data ?? []);
    setLoading(false);
  };

  useEffect(() => { if (eventId) fetchData(); }, [eventId]);

  const openAdd = () => { setEditing(null); setForm({ ...EMPTY_FORM }); setShowForm(true); };
  const openEdit = (s: ExpoSpace) => {
    setEditing(s);
    setForm(expoToInput(s));
    setShowForm(true);
  };

  const handleSave = async (keepOpen = false) => {
    const problem = validateExpo(form).name;
    if (problem) { toast.error(problem); return; }
    setSaving(true);

    // Feature 016 Data Entry UX pass — "Save & Add Another" retains
    // `is_exhibitor`/`is_sponsor` (organisers commonly enter a whole batch of
    // exhibitors, then a whole batch of sponsors, back-to-back) — every
    // identity/contact-specific field always clears.
    const afterSuccess = () => {
      if (keepOpen && !editing) setForm({ ...EMPTY_FORM, is_exhibitor: form.is_exhibitor, is_sponsor: form.is_sponsor });
      else setShowForm(false);
      fetchData();
    };

    if (editing) {
      const { error } = await updateExpo(supabase, eventId, editing.id, form);
      if (error) toast.error(friendlyError(error));
      else { toast.success('Updated'); afterSuccess(); }
    } else {
      const { error } = await createExpo(supabase, eventId, form, spaces.length);
      if (error) toast.error(friendlyError(error));
      else { toast.success('Added'); afterSuccess(); }
    }
    setSaving(false);
  };

  const handleDelete = async (id: string, name: string) => {
    if (!(await confirm({ message: `Delete "${name}"?`, confirmLabel: 'Delete', destructive: true }))) return;
    const { error } = await deleteExpo(supabase, id);
    if (error) toast.error(friendlyError(error));
    else { toast.success('Deleted'); fetchData(); }
  };

  const filtered = spaces.filter(s => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return s.name.toLowerCase().includes(q) || (s.summary ?? '').toLowerCase().includes(q);
  });

  const importExpoRow = (row: ExpoCsvRow) => importExpo(supabase, eventId, row, spaces.length);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <SectionHeader sectionKey="expo" desc={`${spaces.length} exhibitor${spaces.length !== 1 ? 's' : ''} and sponsor${spaces.length !== 1 ? 's' : ''} in the directory`} />
        <div className="flex gap-2 flex-shrink-0">
          <button onClick={() => setCsvOpen(true)} className="btn-secondary">
            <span className="material-symbols-outlined text-[18px]">upload_file</span> Import spreadsheet
          </button>
          <button onClick={openAdd} className="btn-primary">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span> Add exhibitor or sponsor
          </button>
        </div>
      </div>

      {/* Search */}
      {!loading && spaces.length > 0 && (
        <div className="mb-4 max-w-sm">
          <input type="text" placeholder="Search by name or summary..." value={search} onChange={e => setSearch(e.target.value)} className="input w-full" />
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="animate-pulse space-y-3">{[1, 2, 3].map(i => <div key={i} className="h-20 bg-surface-container-low rounded-[20px]" />)}</div>
      ) : spaces.length === 0 ? (
<EmptyState
          icon="storefront"
          title="No exhibitors or sponsors yet"
          description="The companies attendees can browse in the app’s Expo directory, with their offer and contact details."
          actions={<><button onClick={openAdd} className="btn-primary"><span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span> Add exhibitor or sponsor</button><button onClick={() => setCsvOpen(true)} className="btn-secondary"><span className="material-symbols-outlined text-[18px]" aria-hidden="true">upload_file</span> Import spreadsheet</button></>}
        />
      ) : filtered.length === 0 ? (
        <div className="text-center py-10 bg-white border border-[#E4EAF0] rounded-[20px] panel-shadow">
          <p className="material-symbols-outlined text-5xl text-on-surface-variant/30 mb-3">search</p>
          <p className="text-on-surface-variant">No exhibitors or sponsors match your search.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(s => (
            <div key={s.id} onClick={() => openEdit(s)} className="flex items-center gap-4 bg-white border border-[#E4EAF0] rounded-2xl panel-shadow px-4 py-3 hover:border-primary/30 transition cursor-pointer">
              {s.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.image_url} alt={s.name} className="w-12 h-12 rounded-lg object-cover flex-shrink-0" />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-surface-container-low flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-on-surface-variant/50">storefront</span>
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-semibold text-on-surface truncate">{s.name}</p>
                  {s.event_id === null && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant flex-shrink-0">Global</span>
                  )}
                  {s.is_exhibitor && <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-primary/10 text-primary flex-shrink-0">Exhibitor</span>}
                  {s.is_sponsor && <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-secondary/10 text-secondary flex-shrink-0">Sponsor</span>}
                </div>
                {s.summary && <p className="text-sm text-on-surface-variant truncate mt-0.5">{s.summary}</p>}
                {s.chips.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {s.chips.slice(0, 4).map(chip => (
                      <span key={chip} className="text-[10px] px-1.5 py-0.5 rounded bg-surface-container-low text-on-surface-variant">{chip}</span>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex gap-2 flex-shrink-0" onClick={e => e.stopPropagation()}>
                <button onClick={() => openEdit(s)} className="text-sm text-primary hover:opacity-80 font-medium px-2 py-1 rounded-lg hover:bg-primary/5 transition">Edit</button>
                <button onClick={() => handleDelete(s.id, s.name)} className="text-sm text-error hover:opacity-80 font-medium px-2 py-1 rounded-lg hover:bg-error/5 transition">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Form modal */}
      <FormModal open={showForm} onClose={() => setShowForm(false)} title={editing ? 'Edit Exhibitor or Sponsor' : 'New Exhibitor or Sponsor'}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="label">Company name *</label>
            <input className="input" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="TechCorp Solutions" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Summary</label>
            <input className="input" value={form.summary} onChange={e => setForm(p => ({ ...p, summary: e.target.value }))} placeholder="One-line summary shown on the list card" />
          </div>
          <div className="sm:col-span-2">
            <ImageField
              label="Logo / Image"
              value={form.image_url}
              onChange={(url) => setForm(p => ({ ...p, image_url: url }))}
              onBrowse={currentEvent?.organization_id ? () => setPickerOpen(true) : undefined}
              compact
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Chips</label>
            <TagInput value={form.chips} onChange={(chips) => setForm(p => ({ ...p, chips }))} placeholder="POS devices" />
            <p className="hint">Short tags shown on the card, e.g. &quot;POS devices&quot;, &quot;Loans&quot;</p>
          </div>
          <div className="sm:col-span-2">
            <label className="label">Intro</label>
            <textarea className="input h-16 resize-none" value={form.intro} onChange={e => setForm(p => ({ ...p, intro: e.target.value }))} placeholder="Detail-page intro paragraph" data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">What We&apos;re Offering</label>
            <textarea className="input h-16 resize-none" value={form.offering} onChange={e => setForm(p => ({ ...p, offering: e.target.value }))} placeholder="Detail-page offering body" data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false" />
          </div>
          <div>
            <label className="label">Contact Name</label>
            <input className="input" value={form.contact_name} onChange={e => setForm(p => ({ ...p, contact_name: e.target.value }))} placeholder="Team Lead" />
          </div>
          <div>
            <label className="label">Contact Email</label>
            <input type="email" className="input" value={form.contact_email} onChange={e => setForm(p => ({ ...p, contact_email: e.target.value }))} placeholder="team@techcorp.com" />
          </div>
          <div>
            <label className="label">Contact Phone</label>
            <input className="input" value={form.contact_phone} onChange={e => setForm(p => ({ ...p, contact_phone: e.target.value }))} placeholder="+27 11 000 0000" />
            <p className="hint">Powers the in-app &quot;Call Booth&quot; button</p>
          </div>
          <div className="flex items-center gap-6 sm:col-span-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.is_exhibitor} onChange={e => setForm(p => ({ ...p, is_exhibitor: e.target.checked }))} className="w-4 h-4 accent-primary rounded" />
              <span className="text-sm font-medium text-on-surface">Exhibitor</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.is_sponsor} onChange={e => setForm(p => ({ ...p, is_sponsor: e.target.checked }))} className="w-4 h-4 accent-primary rounded" />
              <span className="text-sm font-medium text-on-surface">Sponsor</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.is_global} onChange={e => setForm(p => ({ ...p, is_global: e.target.checked }))} className="w-4 h-4 accent-primary rounded" />
              <span className="text-sm font-medium text-on-surface">Apply to all events</span>
            </label>
          </div>
        </div>
        <div className="flex gap-3 mt-4 pt-4 border-t border-outline-variant flex-wrap">
          <button onClick={() => handleSave(false)} disabled={saving} className="btn-primary">{saving ? 'Saving...' : editing ? 'Update' : 'Add to directory'}</button>
          {!editing && (
            <button onClick={() => handleSave(true)} disabled={saving} className="btn-secondary">
              {saving ? 'Saving...' : 'Save & Add Another'}
            </button>
          )}
          <button onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
        </div>
      </FormModal>

      {currentEvent?.organization_id && (
        <AssetPickerModal
          open={pickerOpen}
          organizationId={currentEvent.organization_id}
          onClose={() => setPickerOpen(false)}
          onSelect={(url) => setForm(p => ({ ...p, image_url: url }))}
        />
      )}

      <CsvImportModal<ExpoCsvRow>
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        onImported={fetchData}
        title="Import Expo Directory"
        templateFilename="expo-template.csv"
        columns={EXPO_CSV_COLUMNS}
        sampleRows={EXPO_CSV_SAMPLES}
        parseRow={parseExpoCsvRow}
        importRow={importExpoRow}
      />
    </div>
  );
}
