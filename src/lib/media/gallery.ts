/**
 * Feature 037 — Gallery (attendee photo posts) domain module, both layouts. Reads and
 * moderation go through the existing Feature 028 route (service role on the server,
 * so the viewer's own app blocks never hide photos here); author emails come from
 * get_event_member_contacts (Feature 027). Permissions unchanged: Stawi admins
 * moderate any post; anyone may manage their own.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { eventMemberContacts } from '../profileContacts';

export type GalleryPost = {
  id: string;
  user_id: string;
  image_url: string;
  caption: string | null;
  is_hidden: boolean;
  created_at: string;
  profiles: { full_name: string | null; email: string | null; avatar_url: string | null } | null;
  post_likes: { count: number }[];
};

export type GalleryLoad = { ok: true; posts: GalleryPost[]; canModerate: boolean } | { ok: false; message: string };

export async function loadGallery(client: SupabaseClient, eventId: string, signal?: AbortSignal): Promise<GalleryLoad> {
  const [res, contacts] = await Promise.all([
    fetch(`/api/events/${eventId}/gallery`, { signal }).catch(() => null), // aborted, or offline
    eventMemberContacts(client, eventId),
  ]);
  const body = res ? await res.json().catch(() => ({})) : {};
  if (!res || !res.ok) return { ok: false, message: body.message ?? 'Failed to load gallery' };
  const posts = ((body.posts as GalleryPost[]) ?? []).map((p) => ({
    ...p,
    profiles: p.profiles ? { ...p.profiles, email: contacts.get(p.user_id)?.email ?? null } : null,
  }));
  return { ok: true, posts, canModerate: body.canModerate === true };
}

/** The route's own message on failure (today's behaviour), else the fallback. */
async function postRequest(eventId: string, id: string, init: RequestInit, fallback: string): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/events/${eventId}/gallery/${id}`, init);
    if (res.ok) return { ok: true };
    const body = await res.json().catch(() => ({}));
    return { ok: false, message: body.message ?? fallback };
  } catch {
    return { ok: false, message: fallback };
  }
}

export const setPostHidden = (eventId: string, id: string, hidden: boolean) =>
  postRequest(
    eventId,
    id,
    { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isHidden: hidden }) },
    'This photo couldn’t be updated — try again.'
  );

export const deletePost = (eventId: string, id: string) =>
  postRequest(eventId, id, { method: 'DELETE' }, 'This photo couldn’t be deleted — try again.');

export const DELETE_POST_MESSAGE = 'Delete this post? This also removes its likes and comments.';

export const canManagePost = (p: GalleryPost, canModerate: boolean, userId: string | null | undefined) => canModerate || p.user_id === userId;
export const likeCount = (p: GalleryPost) => p.post_likes[0]?.count ?? 0;
export const authorName = (p: GalleryPost) => p.profiles?.full_name ?? p.profiles?.email ?? 'Unknown';

export type GalleryView = 'visible' | 'hidden' | 'all';
export function matchesPost(p: GalleryPost, query: string, view: GalleryView) {
  const q = query.trim().toLowerCase();
  return (
    (view === 'all' || (view === 'hidden') === p.is_hidden) &&
    (!q || (p.caption ?? '').toLowerCase().includes(q) || authorName(p).toLowerCase().includes(q))
  );
}
