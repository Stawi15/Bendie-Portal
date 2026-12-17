'use client';

import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data/DataTable';
import { MediaGrid } from '@/components/data/MediaGrid';
import { formatSize } from '@/lib/org/format';
import type { OrgAssets } from '@/lib/org/useOrgAssets';
import { useLibraryAccess, useOrgAdmin } from '@/lib/useWorkspaceRole';

/*
 * Feature 047c — the organisation Library (Studio 2.0; doc 17 "Library"). Today's shared
 * assets as a media grid (the 037 pattern): upload, search by name, open the full image,
 * copy its link, delete with confirmation. Reusing speakers and contacts across events is the
 * later part of Library and needs approval (doc 40 Q9).
 */

const textBtn = 'h-8 px-2 rounded-ui-sm text-xs font-medium text-primary hover:bg-primary/5 disabled:opacity-50';
const dangerBtn = 'h-8 px-2 rounded-ui-sm text-xs font-medium text-error hover:bg-error/5 disabled:opacity-50 ml-auto';

export function LibraryPageV2({ lib }: { lib: OrgAssets }) {
  const { organizationId, orgLoading, fileInputRef, assets, loading, uploading, deletingId, loadFailed, fetchAssets, handleFiles, handleDelete, handleCopyUrl } = lib;
  // Feature 072: organisation staff and the organisation's event organisers see and upload
  // (replacing 050's "managed by Stawi" note); only org admins and platform admins delete. The
  // database rules enforce this; Delete is hidden for everyone else (and while the role loads).
  const { isOrgAdmin: canDelete } = useOrgAdmin(organizationId);
  // 072 (narrowed 2026-12-17): plain members who organise no event can't use the Library; they
  // get a note instead of an empty page and an Upload that the rules would refuse.
  const { canUseLibrary, loading: accessLoading } = useLibraryAccess(organizationId);
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const shown = useMemo(() => (q ? assets.filter((a) => a.name.toLowerCase().includes(q)) : assets), [assets, q]);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h1 className="font-headline-md text-headline-md text-on-surface">Library</h1>
          <p className="text-body-sm font-body-sm text-on-surface-variant mt-1">
            {canUseLibrary || accessLoading
              ? 'Images shared across your organisation. Upload them here, then pick them while editing any event (App appearance, News, Expo, Event photos).'
              : 'Images shared across your organisation.'}
          </p>
        </div>
        <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => handleFiles(e.target.files)} aria-hidden="true" tabIndex={-1} />
        {canUseLibrary && (
        <button type="button" className="btn-primary" onClick={() => fileInputRef.current?.click()} disabled={uploading || !organizationId}>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            upload
          </span>
          {uploading ? 'Uploading…' : 'Upload images'}
        </button>
        )}
      </div>

      {loading || orgLoading || accessLoading ? (
        <ul className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3" aria-busy="true" aria-label="Loading the library">
          {[1, 2, 3, 4].map((i) => (
            <li key={i} className="aspect-[4/3] rounded-ui-lg bg-surface-container-low animate-pulse" />
          ))}
        </ul>
      ) : !canUseLibrary ? (
        <DataTable.Empty icon="lock" title="Only organisation admins and event organisers can use the Library">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">Ask an organisation admin to add images, or to make you an organiser of one of the events.</p>
        </DataTable.Empty>
      ) : loadFailed ? (
        <DataTable.Error title="Couldn’t load the library" onRetry={fetchAssets} />
      ) : assets.length === 0 ? (
        <DataTable.Empty icon="inventory_2" title="No images yet">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">Upload logos, banners and other images to reuse them across your events.</p>
        </DataTable.Empty>
      ) : (
        <>
          <div className="mb-3 flex">
            <DataTable.Search value={search} onChange={setSearch} placeholder="Search images…" label="Search the library" />
          </div>
          {shown.length === 0 ? (
            <DataTable.Empty icon="search" title="No images match" />
          ) : (
            <MediaGrid
              items={shown}
              getId={(a) => a.id}
              label="Library"
              itemLabel={(a) => `Open ${a.name} in a new tab`}
              imageOf={(a) => a.url}
              onOpen={(a) => window.open(a.url, '_blank', 'noopener,noreferrer')}
              meta={(a) => (
                <>
                  <span className="block text-sm font-medium text-on-surface truncate" title={a.name}>
                    {a.name}
                  </span>
                  <span className="block text-xs text-on-surface-variant">{formatSize(a.size_bytes) || ' '}</span>
                </>
              )}
              actions={(a) => (
                <>
                  <button type="button" className={textBtn} onClick={() => handleCopyUrl(a.url)}>
                    Copy link<span className="sr-only"> to {a.name}</span>
                  </button>
                  {canDelete && (
                    <button type="button" className={dangerBtn} onClick={() =>
                        handleDelete(a, {
                          title: 'Delete image',
                          message: `Delete "${a.name}" from the Library? This can't be undone, and any event still using it (App appearance, News, Expo, Event photos) will show a missing image.`,
                        })
                      } disabled={deletingId === a.id}>
                      {deletingId === a.id ? 'Deleting…' : 'Delete'}
                      <span className="sr-only"> {a.name}</span>
                    </button>
                  )}
                </>
              )}
            />
          )}
        </>
      )}
    </div>
  );
}
