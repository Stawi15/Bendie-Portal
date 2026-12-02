'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { friendlyError } from '@/lib/userFacingError';
import { useLatestRequest } from '@/lib/useLatestRequest';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { DataTable } from '@/components/data/DataTable';
import { MediaGrid } from '@/components/data/MediaGrid';
import { StatusBadge } from '@/components/data/StatusBadge';
import { ReorderButtons } from '@/components/data/ReorderButtons';
import { useRecordParam } from '@/components/data/useRecordParam';
import { RightPanel } from '@/components/shell/RightPanel';
import { EventPhotoInspector } from '@/components/entities/EventPhotoInspector';
import { reorderWithin, saveOrder } from '@/lib/content/order';
import { listEventPhotos, matchesPhoto, setEventPhotoFeatured, type EventPhoto } from '@/lib/media/eventPhotos';

/*
 * Feature 037 — curated Event photos in the Studio 2.0 layout: a grid in saved order
 * with ↑/↓ and Feature on each card (order hidden while searching/filtering), and the
 * photo inspector (`?photo=<id>|new`).
 */

export function EventPhotosPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const startRequest = useLatestRequest();
  const record = useRecordParam('photo');
  const [photos, setPhotos] = useState<EventPhoto[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [search, setSearch] = useState('');
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [moving, setMoving] = useState(false);

  const load = useCallback(async () => {
    const signal = startRequest();
    const { data, error } = await listEventPhotos(supabase, eventId).abortSignal(signal);
    if (signal.aborted) return;
    if (error) return setStatus((s) => (s === 'ready' ? s : 'error'));
    setPhotos((data ?? []) as EventPhoto[]);
    setStatus('ready');
  }, [eventId, startRequest]);
  useEffect(() => {
    if (eventId) void load();
  }, [eventId, load]);

  const shown = useMemo(() => photos.filter((p) => matchesPhoto(p, search, featuredOnly)), [photos, search, featuredOnly]);
  const filtered = !!search.trim() || featuredOnly;
  const openId = record.openId;
  const openPhoto = openId && openId !== 'new' ? (photos.find((p) => p.id === openId) ?? null) : null;
  const inspectorOpen = openId === 'new' || !!openPhoto;
  useEffect(() => {
    if (status !== 'ready' || !openId || openId === 'new') return;
    if (!photos.some((p) => p.id === openId)) {
      toast.error('That photo couldn’t be found.');
      record.clearUnknown();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, openId, photos]);

  const move = async (p: EventPhoto, dir: 'up' | 'down') => {
    const updates = reorderWithin(photos, p.id, dir);
    if (!updates.length) return;
    setMoving(true);
    const { error } = await saveOrder(supabase, 'event_photos', updates);
    setMoving(false);
    if (error) toast.error(error);
    await load();
  };
  const position = (p: EventPhoto) => {
    const i = photos.findIndex((x) => x.id === p.id);
    return { canUp: i > 0, canDown: i < photos.length - 1 };
  };
  const toggleFeatured = async (p: EventPhoto) => {
    const { data, error } = await setEventPhotoFeatured(supabase, p.id, !p.is_featured);
    if (error || !data?.length) toast.error(error ? friendlyError(error) : 'You don’t have permission to change this photo.');
    await load();
  };

  const addButton = (
    <button type="button" onClick={() => void record.open('new')} className="btn-primary">
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
        add
      </span>{' '}
      Add photo
    </button>
  );
  const label = (p: EventPhoto) => p.caption || 'photo';

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <SectionHeader sectionKey="event-photos" desc={`${photos.length} photo${photos.length !== 1 ? 's' : ''} curated for this event`} />
        {addButton}
      </div>

      {status === 'loading' ? (
        <DataTable.Loading />
      ) : status === 'error' ? (
        <DataTable.Error title="We couldn’t load the photos." onRetry={() => { setStatus('loading'); void load(); }} />
      ) : photos.length === 0 ? (
        <DataTable.Empty icon="add_photo_alternate" title="No photos yet">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">Add the first one to get this event’s gallery started.</p>
          <div className="mt-4">{addButton}</div>
        </DataTable.Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 mb-3">
            <div className="w-full sm:w-72">
              <label htmlFor="photos-search" className="sr-only">
                Search captions
              </label>
              <input id="photos-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search captions…" className="input" />
            </div>
            <label className="flex items-center gap-2 h-control text-sm text-on-surface cursor-pointer">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={featuredOnly} onChange={(e) => setFeaturedOnly(e.target.checked)} />
              Featured only
            </label>
          </div>
          {shown.length === 0 ? (
            <DataTable.Empty icon="search" title="No photos match" />
          ) : (
            <MediaGrid
              items={shown}
              getId={(p) => p.id}
              label="Event photos"
              itemLabel={(p) => `Edit ${label(p)}${p.is_featured ? ' (featured)' : ''}`}
              imageOf={(p) => p.image_url}
              onOpen={(p) => void record.open(p.id)}
              selectedId={openPhoto?.id ?? null}
              overlay={(p) => (p.is_featured ? <StatusBadge.Info icon="star">Featured</StatusBadge.Info> : null)}
              meta={(p) => <span className="block text-xs text-on-surface-variant truncate">{p.caption || 'No caption'}</span>}
              actions={(p) => (
                <>
                  {!filtered && <ReorderButtons label={label(p)} {...position(p)} onMove={(d) => void move(p, d)} disabled={moving} />}
                  <button type="button" onClick={() => void toggleFeatured(p)} className="ml-auto h-8 px-2 rounded-ui-sm text-xs font-medium text-primary hover:bg-primary/5">
                    {p.is_featured ? 'Unfeature' : 'Feature'}
                    <span className="sr-only"> {label(p)}</span>
                  </button>
                </>
              )}
            />
          )}
        </>
      )}

      <RightPanel.Portal open={inspectorOpen} title={openId === 'new' ? 'New photo' : 'Photo'} onClose={() => void record.close()}>
        {inspectorOpen && (
          <>
            {openPhoto && !filtered && (
              <div className="flex items-center justify-between gap-2 mb-4 text-sm text-on-surface-variant">
                <span>Position in the gallery</span>
                <ReorderButtons label={label(openPhoto)} {...position(openPhoto)} onMove={(d) => void move(openPhoto, d)} disabled={moving} />
              </div>
            )}
            <EventPhotoInspector
              key={openId ?? 'none'}
              eventId={eventId}
              photo={openPhoto}
              photos={photos}
              onCancel={() => void record.close()}
              onSaved={async (id, wasNew) => {
                await load();
                if (wasNew) record.replaceWith(id);
              }}
              onDeleted={() => {
                const deletedId = openId;
                record.leave();
                setPhotos((prev) => prev.filter((p) => p.id !== deletedId));
                void load();
              }}
            />
          </>
        )}
      </RightPanel.Portal>
    </div>
  );
}
