'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { friendlyError } from '@/lib/userFacingError';
import { useEvent } from '@/contexts/EventContext';
import { useConfirm } from '@/contexts/ConfirmContext';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { DataTable, type DataTableColumn } from '@/components/data/DataTable';
import {
  extensionOf,
  fileLink,
  folderFor,
  formatSize,
  listFiles,
  matchesFile,
  removeFile,
  replacesExisting,
  sanitizeFileName,
  uploadFile,
  type EventFile,
} from '@/lib/media/files';

/*
 * Feature 037 — event Files in the Studio 2.0 layout: a table (search, type filter),
 * upload by button or by dropping files on the page, and Open / Copy link / Delete per
 * file (explicit buttons; clicking a row doesn't open anything — review 037 #1). An upload with the same name as an existing file asks before replacing it.
 */

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

function ExtBadge({ name }: { name: string }) {
  return (
    <span className="w-10 h-10 rounded-ui-md bg-surface-container-low flex items-center justify-center flex-shrink-0 text-[10px] font-bold text-on-surface-variant" aria-hidden="true">
      {extensionOf(name).slice(0, 4)}
    </span>
  );
}

export function FilesPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const { currentEvent } = useEvent();
  const confirm = useConfirm();
  const inputRef = useRef<HTMLInputElement>(null);
  const folder = folderFor(currentEvent?.organization_id, eventId);
  const [files, setFiles] = useState<EventFile[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const load = useCallback(async () => {
    if (!folder) return;
    const r = await listFiles(supabase, folder);
    if (r.error) return setStatus((s) => (s === 'ready' ? s : 'error'));
    setFiles(r.data ?? []);
    setStatus('ready');
  }, [folder]);
  useEffect(() => {
    void load();
  }, [load]);

  const types = useMemo(() => [...new Set(files.map((f) => extensionOf(f.name)))].sort(), [files]);
  const shown = useMemo(() => files.filter((f) => matchesFile(f, search, type)), [files, search, type]);
  const filtered = !!search.trim() || !!type;

  const upload = async (list: FileList | File[] | null) => {
    if (!list || !folder) return;
    const all = Array.from(list);
    // Clear the picker straight away, so choosing the same file again (e.g. after
    // cancelling a replacement) still triggers an upload.
    if (inputRef.current) inputRef.current.value = '';
    if (!all.length) return;
    // Ask before replacing a file with the same name (the current layout replaces silently).
    const toUpload: File[] = [];
    for (const file of all) {
      if (replacesExisting(file.name, files)) {
        const ok = await confirm({
          title: 'Replace file?',
          message: `"${sanitizeFileName(file.name)}" already exists. Replace it with the new upload? Attendees will get the new version.`,
          confirmLabel: 'Replace',
        });
        if (!ok) continue;
      }
      toUpload.push(file);
    }
    if (!toUpload.length) return;
    let ok = 0;
    setProgress({ done: 0, total: toUpload.length });
    for (const [i, file] of toUpload.entries()) {
      const { error } = await uploadFile(supabase, folder, file);
      if (error) toast.error(`${file.name}: ${friendlyError(error, 'couldn’t be uploaded — try again.')}`);
      else ok++;
      setProgress({ done: i + 1, total: toUpload.length });
    }
    setProgress(null);
    if (ok) {
      toast.success(`Uploaded ${ok} file${ok > 1 ? 's' : ''}`);
      await load();
    }
  };

  const open = async (f: EventFile) => {
    if (!folder) return;
    const { data, error } = await fileLink(supabase, folder, f.name);
    if (error || !data) return void toast.error('Failed to generate a link for this file');
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };
  const copy = async (f: EventFile) => {
    if (!folder) return;
    const { data, error } = await fileLink(supabase, folder, f.name);
    if (error || !data) return void toast.error('Failed to generate a link for this file');
    await navigator.clipboard.writeText(data.signedUrl);
    toast.success('Link copied (expires in 1 hour)');
  };
  const remove = async (f: EventFile) => {
    if (!folder) return;
    const ok = await confirm({
      title: 'Delete file',
      message: `Delete "${f.name}"? Attendees will no longer be able to download it. This cannot be undone.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await removeFile(supabase, folder, f.name);
    if (error) return void toast.error(friendlyError(error));
    toast.success('File deleted');
    setFiles((prev) => prev.filter((x) => x.name !== f.name));
  };

  const actionBtn = 'h-8 w-8 inline-flex items-center justify-center rounded-ui-sm text-on-surface-variant hover:text-primary hover:bg-primary/5';
  const actions = (f: EventFile) => (
    <span className="inline-flex items-center" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <button type="button" className={actionBtn} onClick={() => void open(f)} aria-label={`Open ${f.name}`} title="Open">
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">open_in_new</span>
      </button>
      <button type="button" className={actionBtn} onClick={() => void copy(f)} aria-label={`Copy a link to ${f.name}`} title="Copy link">
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">content_copy</span>
      </button>
      <button type="button" className={`${actionBtn} hover:!text-error hover:!bg-error/5`} onClick={() => void remove(f)} aria-label={`Delete ${f.name}`} title="Delete">
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">delete</span>
      </button>
    </span>
  );

  const columns: DataTableColumn<EventFile>[] = [
    {
      id: 'name',
      header: 'File',
      sortValue: (f) => f.name.toLowerCase(),
      cell: (f) => (
        <span className="flex items-center gap-3 min-w-0">
          <ExtBadge name={f.name} />
          <span className="font-medium text-on-surface truncate" title={f.name}>
            {f.name}
          </span>
        </span>
      ),
    },
    { id: 'type', header: 'Type', priority: 'secondary', className: 'w-[80px]', sortValue: (f) => extensionOf(f.name), cell: (f) => <span className="text-on-surface-variant">{extensionOf(f.name)}</span> },
    { id: 'size', header: 'Size', className: 'w-[96px]', sortValue: (f) => f.size ?? 0, cell: (f) => <span className="text-on-surface-variant tabular-nums">{formatSize(f.size) || '—'}</span> },
    { id: 'updated', header: 'Updated', priority: 'secondary', className: 'w-[120px]', sortValue: (f) => f.updatedAt ?? '', cell: (f) => <span className="text-on-surface-variant">{fmtDate(f.updatedAt)}</span> },
    { id: 'actions', header: 'Actions', hideHeader: true, className: 'w-[120px]', cell: actions },
  ];

  const uploadButton = (
    <button type="button" className="btn-primary" onClick={() => inputRef.current?.click()} disabled={!!progress || !folder}>
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        upload_file
      </span>{' '}
      {progress ? `Uploading ${progress.done} of ${progress.total}…` : 'Upload files'}
    </button>
  );

  return (
    <div
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragging(false);
        void upload(e.dataTransfer.files);
      }}
      className="relative"
    >
      <input ref={inputRef} type="file" multiple className="hidden" onChange={(e) => void upload(e.target.files)} aria-hidden="true" tabIndex={-1} />
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <SectionHeader sectionKey="files" desc={`${files.length} file${files.length !== 1 ? 's' : ''} available for attendees to download`} />
        {uploadButton}
      </div>
      <p className="hint mb-4">PDFs, agendas, sponsor decks or other documents attendees can open in the app. Drop files anywhere on this page to upload them.</p>

      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-10 rounded-ui-lg border-2 border-dashed border-primary bg-primary/5 flex items-center justify-center" aria-hidden="true">
          <span className="rounded-ui-md bg-surface-container-lowest px-4 py-2 text-sm font-medium text-primary shadow-elev-1">Drop to upload</span>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {progress ? `Uploading ${progress.done} of ${progress.total}` : ''}
      </p>

      {status === 'loading' ? (
        <DataTable.Loading />
      ) : status === 'error' ? (
        <DataTable.Error title="We couldn’t load the files." onRetry={() => { setStatus('loading'); void load(); }} />
      ) : files.length === 0 ? (
        <DataTable.Empty icon="folder_open" title="No files yet">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">Upload the first document for this event, or drop files here.</p>
          <div className="mt-4">{uploadButton}</div>
        </DataTable.Empty>
      ) : (
        <DataTable.Root
          data={shown}
          columns={columns}
          getRowId={(f) => f.name}
          label="Event files"
          rowLabel={(f) => f.name}
          renderListItem={(f) => (
            <span className="flex items-center gap-3 min-w-0">
              <ExtBadge name={f.name} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-sm text-on-surface truncate">{f.name}</span>
                <span className="block text-xs text-on-surface-variant">
                  {[formatSize(f.size), fmtDate(f.updatedAt)].filter(Boolean).join(' · ')}
                </span>
              </span>
              {actions(f)}
            </span>
          )}
        >
          <DataTable.Toolbar>
            <DataTable.Search value={search} onChange={setSearch} placeholder="Search file names…" label="Search files" />
            <DataTable.Filter label="Type" allLabel="All types" value={type} onChange={setType} options={types.map((t) => ({ value: t, label: t }))} />
            <DataTable.Reset active={filtered} onReset={() => { setSearch(''); setType(''); }}>
              Reset filters
            </DataTable.Reset>
          </DataTable.Toolbar>
          {shown.length === 0 ? <DataTable.Empty icon="search" title="No files match" /> : <DataTable.Body />}
        </DataTable.Root>
      )}
    </div>
  );
}
