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
import { useLatestRequest } from '@/lib/useLatestRequest';
import {
  NEWS_CSV_COLUMNS,
  NEWS_CSV_SAMPLES,
  createNews,
  deleteNews,
  importNewsRow as importNews,
  listNews,
  newsToInput,
  parseNewsCsvRow,
  setNewsFeatured,
  updateNews,
  validateNews,
  type NewsCsvRow,
  type NewsInput,
  type NewsItem,
} from '@/lib/content/news';

/* Feature 035 — the News page in the current layout (v1): today's page, moved from the
 * route unchanged apart from its data calls and rules (src/lib/content/news.ts). */

type NewsForm = NewsInput;

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * ISO → `datetime-local` value in the browser's LOCAL time. This used
 * `toISOString().slice(0, 16)` (UTC) while saving parses the input as local time, so
 * outside UTC, opening and re-saving an article shifted its published time (the same
 * fix the Agenda got in Feature 016; also fixed on `main`).
 */
function toLocal(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function nowLocal() {
  return toLocal(new Date().toISOString());
}

const emptyForm = (): NewsForm => ({
  title: '', summary: '', body: '', themes: [], image_url: '',
  is_featured: false, registration_url: '', read_time_minutes: '',
  published_at: nowLocal(), is_global: false,
});

export function NewsPageV1() {
  const { eventId } = useParams<{ eventId: string }>();
  const { currentEvent } = useEvent();
  const confirm = useConfirm();

  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<NewsItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<NewsForm>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);

  // Feature 016 (main-tab performance pass): cancel this load when the user leaves the
  // tab (or reloads it); an aborted load never toasts or writes state.
  const startRequest = useLatestRequest();

  const fetchData = async () => {
    const signal = startRequest();
    // Matches the app's own read order — published_at desc, not display_order
    // (display_order exists on this table but schema-reference.md confirms
    // the app never actually reads it for news_items).
    const { data, error } = await listNews(supabase, eventId).abortSignal(signal);
    if (signal.aborted) return;
    if (error) toast.error('Failed to load news feed');
    else setItems(data ?? []);
    setLoading(false);
  };

  useEffect(() => { if (eventId) fetchData(); }, [eventId]);

  const openAdd = () => { setEditing(null); setForm(emptyForm()); setShowForm(true); };
  const openEdit = (n: NewsItem) => {
    setEditing(n);
    setForm(newsToInput(n, (iso) => toLocal(iso)));
    setShowForm(true);
  };

  const handleSave = async (keepOpen = false) => {
    const problem = validateNews(form).title;
    if (problem) { toast.error(problem); return; }
    setSaving(true);

    // Feature 016 Data Entry UX pass — "Save & Add Another" retains `themes`
    // (plausible for a batch of related announcements entered back-to-back)
    // and resets `published_at` to "now" fresh, per article; every other
    // field is genuinely per-article and always clears.
    const afterSuccess = () => {
      if (keepOpen && !editing) setForm({ ...emptyForm(), themes: form.themes });
      else setShowForm(false);
      fetchData();
    };

    if (editing) {
      const { error } = await updateNews(supabase, eventId, editing.id, form);
      if (error) toast.error(friendlyError(error));
      else { toast.success('Article updated'); afterSuccess(); }
    } else {
      const { error } = await createNews(supabase, eventId, form);
      if (error) toast.error(friendlyError(error));
      else { toast.success('Article added'); afterSuccess(); }
    }
    setSaving(false);
  };

  const handleDelete = async (id: string, title: string) => {
    if (!(await confirm({ message: `Delete "${title}"?`, confirmLabel: 'Delete', destructive: true }))) return;
    const { error } = await deleteNews(supabase, id);
    if (error) toast.error(friendlyError(error));
    else { toast.success('Deleted'); fetchData(); }
  };

  const toggleFeatured = async (n: NewsItem) => {
    const { error } = await setNewsFeatured(supabase, n.id, !n.is_featured);
    if (error) toast.error(friendlyError(error));
    else fetchData();
  };

  const importNewsRow = (row: NewsCsvRow) => importNews(supabase, eventId, row);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <SectionHeader sectionKey="news" desc={`${items.length} article${items.length !== 1 ? 's' : ''}`} />
        <div className="flex gap-2 flex-shrink-0">
          <button onClick={() => setCsvOpen(true)} className="btn-secondary">
            <span className="material-symbols-outlined text-[18px]">upload_file</span> Import spreadsheet
          </button>
          <button onClick={openAdd} className="btn-primary">
            <span className="material-symbols-outlined text-[18px]">add</span> Add Article
          </button>
        </div>
      </div>

      {loading ? (
        <div className="animate-pulse space-y-3">{[1, 2, 3].map(i => <div key={i} className="h-24 bg-surface-container-low rounded-[20px]" />)}</div>
      ) : items.length === 0 ? (
<EmptyState
          icon="newspaper"
          title="No articles yet"
          description="Announcements and stories attendees read in the app’s News Feed. Featured articles appear at the top."
          actions={<><button onClick={openAdd} className="btn-primary"><span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span> Add article</button><button onClick={() => setCsvOpen(true)} className="btn-secondary"><span className="material-symbols-outlined text-[18px]" aria-hidden="true">upload_file</span> Import spreadsheet</button></>}
        />
      ) : (
        <div className="space-y-3">
          {items.map(n => (
            <div key={n.id} onClick={() => openEdit(n)} className="flex items-center gap-4 bg-white border border-[#E4EAF0] rounded-2xl panel-shadow px-4 py-3 hover:border-primary/30 transition cursor-pointer">
              {n.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={n.image_url} alt={n.title} className="w-12 h-12 rounded-lg object-cover flex-shrink-0" />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-surface-container-low flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-on-surface-variant/50">newspaper</span>
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-semibold text-on-surface truncate">{n.title}</p>
                  {n.is_featured && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-yellow-100 text-yellow-700 flex-shrink-0 inline-flex items-center gap-0.5">
                      <span className="material-symbols-outlined text-[12px]">star</span> Featured
                    </span>
                  )}
                  {n.event_id === null && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant flex-shrink-0">Global</span>
                  )}
                </div>
                {n.summary && <p className="text-sm text-on-surface-variant truncate mt-0.5">{n.summary}</p>}
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <span className="text-xs text-on-surface-variant/70">{new Date(n.published_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  {n.themes.slice(0, 3).map(t => (
                    <span key={t} className="text-[10px] px-1.5 py-0.5 rounded bg-surface-container-low text-on-surface-variant">{t}</span>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 flex-shrink-0" onClick={e => e.stopPropagation()}>
                <button onClick={() => toggleFeatured(n)} title={n.is_featured ? 'Unfeature' : 'Feature'} className={`text-xs px-2 py-1 rounded-lg font-medium transition ${n.is_featured ? 'bg-yellow-50 text-yellow-700 hover:bg-yellow-100' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'}`}>
                  {n.is_featured ? 'Unfeature' : 'Feature'}
                </button>
                <button onClick={() => openEdit(n)} className="text-sm text-primary hover:opacity-80 font-medium px-2 py-1 rounded-lg hover:bg-primary/5 transition">Edit</button>
                <button onClick={() => handleDelete(n.id, n.title)} className="text-sm text-error hover:opacity-80 font-medium px-2 py-1 rounded-lg hover:bg-error/5 transition">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Form modal */}
      <FormModal open={showForm} onClose={() => setShowForm(false)} title={editing ? 'Edit Article' : 'New Article'}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="label">Title *</label>
            <input className="input" value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} placeholder="Coca-Cola Africa Summit Returns" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Summary</label>
            <input className="input" value={form.summary} onChange={e => setForm(p => ({ ...p, summary: e.target.value }))} placeholder="Short preview shown on the Featured and More Stories cards" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Body</label>
            <textarea className="input h-40 resize-none" value={form.body} onChange={e => setForm(p => ({ ...p, body: e.target.value }))} placeholder="Full article text..." data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false" />
            <p className="hint">Separate paragraphs with a blank line — the app renders each one as its own block. Not a list, just one field.</p>
          </div>
          <div className="sm:col-span-2">
            <ImageField
              label="Image"
              value={form.image_url}
              onChange={(url) => setForm(p => ({ ...p, image_url: url }))}
              onBrowse={currentEvent?.organization_id ? () => setPickerOpen(true) : undefined}
              compact
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Themes</label>
            <TagInput value={form.themes} onChange={(themes) => setForm(p => ({ ...p, themes }))} placeholder="AI, Fintech" />
            <p className="hint">Shown as &quot;Summit Themes&quot; on the article page, and drives the News Feed&apos;s theme filter</p>
          </div>
          <div>
            <label className="label">Registration URL</label>
            <input type="url" className="input" value={form.registration_url} onChange={e => setForm(p => ({ ...p, registration_url: e.target.value }))} placeholder="https://..." />
            <p className="hint">Powers &quot;Register Now&quot; — the button is hidden if left blank</p>
          </div>
          <div>
            <label className="label">Read Time (minutes)</label>
            <input type="number" className="input" value={form.read_time_minutes} onChange={e => setForm(p => ({ ...p, read_time_minutes: e.target.value }))} min={0} placeholder="Auto-estimated if left blank" />
          </div>
          <div>
            <label className="label">Published At</label>
            <input type="datetime-local" className="input" value={form.published_at} onChange={e => setForm(p => ({ ...p, published_at: e.target.value }))} />
          </div>
          <div className="flex items-end gap-6 pb-2.5">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.is_featured} onChange={e => setForm(p => ({ ...p, is_featured: e.target.checked }))} className="w-4 h-4 accent-primary rounded" />
              <span className="text-sm font-medium text-on-surface">Featured</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.is_global} onChange={e => setForm(p => ({ ...p, is_global: e.target.checked }))} className="w-4 h-4 accent-primary rounded" />
              <span className="text-sm font-medium text-on-surface">Apply to all events</span>
            </label>
          </div>
        </div>
        <div className="flex gap-3 mt-4 pt-4 border-t border-outline-variant flex-wrap">
          <button onClick={() => handleSave(false)} disabled={saving} className="btn-primary">{saving ? 'Saving...' : editing ? 'Update' : 'Add Article'}</button>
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

      <CsvImportModal<NewsCsvRow>
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        onImported={fetchData}
        title="Import News"
        templateFilename="news-template.csv"
        columns={NEWS_CSV_COLUMNS}
        sampleRows={NEWS_CSV_SAMPLES}
        parseRow={parseNewsCsvRow}
        importRow={importNewsRow}
      />
    </div>
  );
}
