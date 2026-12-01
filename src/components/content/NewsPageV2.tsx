'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { friendlyError } from '@/lib/userFacingError';
import { useLatestRequest } from '@/lib/useLatestRequest';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { CsvImportModal } from '@/components/portal/CsvImportModal';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import { StatusBadge } from '@/components/data/StatusBadge';
import { AllEventsBadge } from '@/components/data/AllEventsBadge';
import { useRecordParam } from '@/components/data/useRecordParam';
import { RightPanel } from '@/components/shell/RightPanel';
import { NewsInspector } from '@/components/entities/NewsInspector';
import {
  NEWS_CSV_COLUMNS,
  NEWS_CSV_SAMPLES,
  importNewsRow,
  listNews,
  matchesNews,
  parseNewsCsvRow,
  setNewsFeatured,
  type NewsCsvRow,
  type NewsFilters,
  type NewsItem,
} from '@/lib/content/news';

/*
 * Feature 035 — News feed in the Studio 2.0 layout: newest first (as the app shows
 * it), search, featured and "All events" filters, feature/unfeature on the row, and
 * the article inspector beside it (`?article=<id>|new`).
 */

const NO_FILTERS: NewsFilters = { featured: false, allEvents: false };
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });

function Thumb({ n, size = 40 }: { n: NewsItem; size?: number }) {
  return n.image_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={n.image_url} alt="" className="rounded-ui-md object-cover flex-shrink-0 bg-surface-container-low" style={{ width: size, height: size }} />
  ) : (
    <span className="rounded-ui-md bg-surface-container-low flex items-center justify-center flex-shrink-0" style={{ width: size, height: size }} aria-hidden="true">
      <span className="material-symbols-outlined text-on-surface-variant/60 text-[20px]">newspaper</span>
    </span>
  );
}

export function NewsPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const startRequest = useLatestRequest();
  const record = useRecordParam('article');
  const [items, setItems] = useState<NewsItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<NewsFilters>(NO_FILTERS);
  const [csvOpen, setCsvOpen] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);

  const load = useCallback(async () => {
    const signal = startRequest();
    const { data, error } = await listNews(supabase, eventId).abortSignal(signal);
    if (signal.aborted) return;
    if (error) return setStatus((s) => (s === 'ready' ? s : 'error'));
    setItems((data ?? []) as NewsItem[]);
    setStatus('ready');
  }, [eventId, startRequest]);
  useEffect(() => {
    if (eventId) void load();
  }, [eventId, load]);

  const shown = useMemo(() => items.filter((n) => matchesNews(n, search, filters)), [items, search, filters]);
  const filtered = !!search.trim() || filters.featured || filters.allEvents;
  const reset = () => {
    setSearch('');
    setFilters(NO_FILTERS);
  };

  const openId = record.openId;
  const openItem = openId && openId !== 'new' ? (items.find((n) => n.id === openId) ?? null) : null;
  const inspectorOpen = openId === 'new' || !!openItem;
  useEffect(() => {
    if (status !== 'ready' || !openId || openId === 'new') return;
    if (!items.some((n) => n.id === openId)) {
      toast.error('That article couldn’t be found.');
      record.clearUnknown();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, openId, items]);

  const toggleFeatured = async (n: NewsItem) => {
    setToggling(n.id);
    const { data, error } = await setNewsFeatured(supabase, n.id, !n.is_featured);
    setToggling(null);
    if (error || !data?.length) toast.error(error ? friendlyError(error) : 'You don’t have permission to change this article.');
    await load();
  };

  const columns: DataTableColumn<NewsItem>[] = [
    {
      id: 'title',
      header: 'Article',
      sortValue: (n) => n.title.toLowerCase(),
      cell: (n) => (
        <span className="flex items-center gap-3 min-w-0">
          <Thumb n={n} />
          <span className="min-w-0">
            <span className="block font-medium text-on-surface truncate">{n.title}</span>
            {n.summary && <span className="block text-xs text-on-surface-variant truncate">{n.summary}</span>}
          </span>
        </span>
      ),
    },
    {
      id: 'published',
      header: 'Published',
      sortValue: (n) => new Date(n.published_at).getTime(),
      className: 'w-[120px] whitespace-nowrap',
      cell: (n) => <span className="text-on-surface-variant tabular-nums">{fmtDate(n.published_at)}</span>,
    },
    {
      id: 'tags',
      header: 'Status',
      className: 'w-[22%]',
      cell: (n) => (
        <span className="flex flex-wrap gap-1">
          {n.is_featured && <StatusBadge.Info icon="star">Featured</StatusBadge.Info>}
          {n.event_id === null && <AllEventsBadge />}
          {!n.is_featured && n.event_id !== null && <span className="text-xs text-on-surface-variant">—</span>}
        </span>
      ),
    },
    {
      id: 'themes',
      header: 'Themes',
      priority: 'secondary',
      className: 'w-[16%]',
      cell: (n) => <span className="text-xs text-on-surface-variant truncate block">{n.themes.join(', ') || '—'}</span>,
    },
    {
      id: 'feature',
      header: 'Feature',
      className: 'w-[120px]',
      cell: (n) => (
        <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            disabled={toggling === n.id}
            onClick={() => void toggleFeatured(n)}
            className="h-control px-3 rounded-ui-md text-sm font-medium text-primary hover:bg-primary/5 disabled:opacity-50"
          >
            {n.is_featured ? 'Unfeature' : 'Feature'}
            <span className="sr-only"> {n.title}</span>
          </button>
        </span>
      ),
    },
  ];

  const addButton = (
    <button type="button" onClick={() => void record.open('new')} className="btn-primary">
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        add
      </span>{' '}
      Add article
    </button>
  );
  const importButton = (
    <button type="button" onClick={() => setCsvOpen(true)} className="btn-secondary">
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        upload_file
      </span>{' '}
      Import spreadsheet
    </button>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <SectionHeader sectionKey="news" desc={`${items.length} article${items.length !== 1 ? 's' : ''}`} />
        <div className="flex flex-wrap gap-2 w-full sm:w-auto sm:flex-shrink-0">
          {importButton}
          {addButton}
        </div>
      </div>

      {status === 'loading' ? (
        <DataTable.Loading />
      ) : status === 'error' ? (
        <DataTable.Error title="We couldn’t load the news feed." onRetry={() => { setStatus('loading'); void load(); }} />
      ) : items.length === 0 ? (
        <DataTable.Empty icon="newspaper" title="No articles yet">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
            Announcements and stories attendees read in the app’s News Feed. Featured articles appear at the top.
          </p>
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            {addButton}
            {importButton}
          </div>
        </DataTable.Empty>
      ) : (
        <DataTable.Root
          data={shown}
          columns={columns}
          getRowId={(n) => n.id}
          onOpenRow={(n) => void record.open(n.id)}
          selectedRowId={openItem?.id ?? null}
          label="News articles"
          rowLabel={(n) => n.title}
          renderListItem={(n) => (
            <span className="flex items-center gap-3 min-w-0">
              <Thumb n={n} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-sm text-on-surface truncate">{n.title}</span>
                <span className="block text-xs text-on-surface-variant">
                  {fmtDate(n.published_at)}
                  {n.is_featured ? ' · Featured' : ''}
                  {n.event_id === null ? ' · All events' : ''}
                </span>
              </span>
            </span>
          )}
        >
          <DataTable.Toolbar>
            <DataTable.Search value={search} onChange={setSearch} placeholder="Search title, summary, themes…" label="Search articles" />
            <label className="flex items-center gap-2 h-control px-2 text-sm text-on-surface cursor-pointer">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={filters.featured} onChange={(e) => setFilters((f) => ({ ...f, featured: e.target.checked }))} />
              Featured only
            </label>
            <label className="flex items-center gap-2 h-control px-2 text-sm text-on-surface cursor-pointer">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={filters.allEvents} onChange={(e) => setFilters((f) => ({ ...f, allEvents: e.target.checked }))} />
              All events only
            </label>
            <DataTable.Reset active={filtered} onReset={reset}>
              Reset filters
            </DataTable.Reset>
          </DataTable.Toolbar>
          {shown.length === 0 ? (
            <DataTable.Empty icon="search" title="No articles match">
              <button type="button" onClick={reset} className="btn-secondary mt-4">
                Reset filters
              </button>
            </DataTable.Empty>
          ) : (
            <DataTable.Body />
          )}
        </DataTable.Root>
      )}

      <RightPanel.Portal open={inspectorOpen} title={openId === 'new' ? 'New article' : 'Article'} onClose={() => void record.close()}>
        {inspectorOpen && (
          <NewsInspector
            key={openId ?? 'none'}
            eventId={eventId}
            item={openItem}
            onCancel={() => void record.close()}
            onSaved={async (id, wasNew, stayNew) => {
              await load();
              if (wasNew && !stayNew) record.replaceWith(id);
            }}
            onDeleted={() => {
              const deletedId = openId;
              record.leave();
              setItems((prev) => prev.filter((n) => n.id !== deletedId));
              void load();
            }}
          />
        )}
      </RightPanel.Portal>

      <CsvImportModal<NewsCsvRow>
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        onImported={() => void load()}
        title="Import news"
        templateFilename="news-template.csv"
        columns={NEWS_CSV_COLUMNS}
        sampleRows={NEWS_CSV_SAMPLES}
        parseRow={parseNewsCsvRow}
        importRow={(row) => importNewsRow(supabase, eventId, row)}
      />
    </div>
  );
}
