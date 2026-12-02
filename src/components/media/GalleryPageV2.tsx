'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useLatestRequest } from '@/lib/useLatestRequest';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm } from '@/contexts/ConfirmContext';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { Avatar } from '@/components/portal/Avatar';
import { DataTable } from '@/components/data/DataTable';
import { MediaGrid } from '@/components/data/MediaGrid';
import { StatusBadge } from '@/components/data/StatusBadge';
import { useRecordParam } from '@/components/data/useRecordParam';
import { RightPanel } from '@/components/shell/RightPanel';
import { formatRelativeTime } from '@/lib/formatRelativeTime';
import {
  DELETE_POST_MESSAGE,
  authorName,
  canManagePost,
  deletePost,
  likeCount,
  loadGallery,
  matchesPost,
  setPostHidden,
  type GalleryPost,
  type GalleryView,
} from '@/lib/media/gallery';

/*
 * Feature 037 — Gallery (attendee posts) in the Studio 2.0 layout: a photo grid with
 * Visible / Hidden / All and search; a post opens large in the side panel
 * (`?post=<id>`) with Hide/Unhide and Delete where today's rule allows.
 */

const VIEWS: { value: GalleryView; label: string }[] = [
  { value: 'visible', label: 'Visible' },
  { value: 'hidden', label: 'Hidden' },
  { value: 'all', label: 'All' },
];

export function GalleryPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const { user } = useAuth();
  const confirm = useConfirm();
  const startRequest = useLatestRequest();
  const record = useRecordParam('post');
  const [posts, setPosts] = useState<GalleryPost[]>([]);
  const [canModerate, setCanModerate] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [view, setView] = useState<GalleryView>('visible');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const signal = startRequest();
    const r = await loadGallery(supabase, eventId, signal);
    if (signal.aborted) return;
    if (!r.ok) return setStatus((s) => (s === 'ready' ? s : 'error'));
    setPosts(r.posts);
    setCanModerate(r.canModerate);
    setStatus('ready');
  }, [eventId, startRequest]);
  useEffect(() => {
    if (eventId) void load();
  }, [eventId, load]);

  const shown = useMemo(() => posts.filter((p) => matchesPost(p, search, view)), [posts, search, view]);
  const hiddenCount = posts.filter((p) => p.is_hidden).length;
  const openId = record.openId;
  const openPost = openId ? (posts.find((p) => p.id === openId) ?? null) : null;
  useEffect(() => {
    if (status !== 'ready' || !openId) return;
    if (!posts.some((p) => p.id === openId)) {
      toast.error('That photo couldn’t be found.');
      record.clearUnknown();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, openId, posts]);

  const toggleHidden = async (p: GalleryPost) => {
    setBusy(true);
    const r = await setPostHidden(eventId, p.id, !p.is_hidden);
    setBusy(false);
    if (!r.ok) return void toast.error(r.message);
    toast.success(p.is_hidden ? 'Shown in the gallery again' : 'Hidden from attendees');
    await load();
  };
  const remove = async (p: GalleryPost) => {
    if (!(await confirm({ message: DELETE_POST_MESSAGE, confirmLabel: 'Delete', destructive: true }))) return;
    setBusy(true);
    const r = await deletePost(eventId, p.id);
    setBusy(false);
    if (!r.ok) return void toast.error(r.message);
    toast.success('Deleted');
    record.leave();
    setPosts((prev) => prev.filter((x) => x.id !== p.id));
    void load();
  };

  return (
    <div>
      <div className="mb-4">
        <SectionHeader sectionKey="gallery" desc={`${posts.length} photo${posts.length !== 1 ? 's' : ''} posted by attendees · ${hiddenCount} hidden`} />
      </div>

      {status === 'loading' ? (
        <DataTable.Loading />
      ) : status === 'error' ? (
        <DataTable.Error title="We couldn’t load the gallery." onRetry={() => { setStatus('loading'); void load(); }} />
      ) : posts.length === 0 ? (
        <DataTable.Empty icon="photo_library" title="No photos posted yet">
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
            Attendees post photos from the app’s Gallery. They appear here for you to review, hide or remove.
          </p>
        </DataTable.Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2 mb-3">
            <div role="tablist" aria-label="Which photos" className="inline-flex gap-1 p-1 rounded-ui-lg bg-surface-container-low">
              {VIEWS.map((v) => (
                <button
                  key={v.value}
                  type="button"
                  role="tab"
                  aria-selected={view === v.value}
                  onClick={() => setView(v.value)}
                  className={`h-control px-3 rounded-ui-md text-sm font-medium ${view === v.value ? 'bg-surface-container-lowest text-primary shadow-elev-1' : 'text-on-surface-variant hover:text-on-surface'}`}
                >
                  {v.label}
                  {v.value === 'hidden' && hiddenCount > 0 ? ` (${hiddenCount})` : ''}
                </button>
              ))}
            </div>
            <div className="w-full sm:w-72">
              <label htmlFor="gallery-search" className="sr-only">
                Search photos
              </label>
              <input id="gallery-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search poster or caption…" className="input" />
            </div>
          </div>
          {shown.length === 0 ? (
            <DataTable.Empty icon="search" title="No photos match" />
          ) : (
            <MediaGrid
              items={shown}
              getId={(p) => p.id}
              label="Attendee photos"
              itemLabel={(p) => `Photo by ${authorName(p)}${p.caption ? `: ${p.caption}` : ''}${p.is_hidden ? ' (hidden)' : ''}`}
              imageOf={(p) => p.image_url}
              onOpen={(p) => void record.open(p.id)}
              selectedId={openPost?.id ?? null}
              dimmed={(p) => p.is_hidden}
              overlay={(p) => (p.is_hidden ? <StatusBadge.Neutral icon="visibility_off">Hidden</StatusBadge.Neutral> : null)}
              meta={(p) => (
                <span className="flex items-center gap-2 min-w-0">
                  <Avatar name={p.profiles?.full_name} email={p.profiles?.email} avatarUrl={p.profiles?.avatar_url} size={20} />
                  <span className="text-xs font-medium text-on-surface truncate">{authorName(p)}</span>
                  <span className="ml-auto text-xs text-on-surface-variant inline-flex items-center gap-0.5 flex-shrink-0">
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      favorite
                    </span>
                    {likeCount(p)}
                    <span className="sr-only"> likes</span>
                  </span>
                </span>
              )}
            />
          )}
        </>
      )}

      <RightPanel.Portal open={!!openPost} title="Photo" onClose={() => void record.close()}>
        {openPost && (
          <div className="space-y-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={openPost.image_url} alt={openPost.caption ?? `Photo by ${authorName(openPost)}`} className="w-full rounded-ui-md object-contain bg-surface-container-low max-h-[60vh]" />
            <div className="flex items-center gap-2">
              <Avatar name={openPost.profiles?.full_name} email={openPost.profiles?.email} avatarUrl={openPost.profiles?.avatar_url} size={28} />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-on-surface truncate">{authorName(openPost)}</span>
                <span className="block text-xs text-on-surface-variant">
                  {formatRelativeTime(openPost.created_at)} · {likeCount(openPost)} like{likeCount(openPost) === 1 ? '' : 's'}
                </span>
              </span>
              {openPost.is_hidden && <StatusBadge.Neutral icon="visibility_off" className="ml-auto">Hidden</StatusBadge.Neutral>}
            </div>
            {openPost.caption && <p className="text-sm text-on-surface whitespace-pre-wrap break-words">{openPost.caption}</p>}
            {canManagePost(openPost, canModerate, user?.id) ? (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-outline-variant">
                <button type="button" className="btn-secondary" disabled={busy} onClick={() => void toggleHidden(openPost)}>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {openPost.is_hidden ? 'visibility' : 'visibility_off'}
                  </span>{' '}
                  {openPost.is_hidden ? 'Show in the gallery' : 'Hide from attendees'}
                </button>
                <button type="button" disabled={busy} onClick={() => void remove(openPost)} className="ml-auto h-control px-3 rounded-ui-md text-sm font-medium text-error hover:bg-error/5">
                  Delete
                </button>
              </div>
            ) : (
              <p className="text-xs text-on-surface-variant pt-2 border-t border-outline-variant">Only Stawi admins, or the person who posted it, can hide or delete this photo.</p>
            )}
          </div>
        )}
      </RightPanel.Portal>
    </div>
  );
}
