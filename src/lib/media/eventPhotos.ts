/**
 * Feature 037 — curated Event photos domain module, both layouts. Today's fields,
 * message and order (display_order).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export type EventPhoto = { id: string; image_url: string; caption: string | null; is_featured: boolean; display_order: number };
export type EventPhotoInput = { image_url: string; caption: string; is_featured: boolean };
export const EMPTY_EVENT_PHOTO: EventPhotoInput = { image_url: '', caption: '', is_featured: false };

export const IMAGE_REQUIRED = 'An image is required';
export const validateEventPhoto = (f: EventPhotoInput): Partial<Record<keyof EventPhotoInput, string>> =>
  f.image_url.trim() ? {} : { image_url: IMAGE_REQUIRED };

export const photoToInput = (p: EventPhoto): EventPhotoInput => ({ image_url: p.image_url, caption: p.caption ?? '', is_featured: p.is_featured });
export const photoPayload = (f: EventPhotoInput) => ({ image_url: f.image_url.trim(), caption: f.caption.trim() || null, is_featured: f.is_featured });

export const listEventPhotos = (client: SupabaseClient, eventId: string) =>
  client.from('event_photos').select('id,image_url,caption,is_featured,display_order').eq('event_id', eventId).order('display_order');

export const createEventPhoto = (client: SupabaseClient, eventId: string, f: EventPhotoInput, displayOrder: number, uploadedBy: string | null) =>
  client.from('event_photos').insert({ ...photoPayload(f), display_order: displayOrder, event_id: eventId, uploaded_by: uploadedBy }).select('id').single();

/** `displayOrder` only when the caller edits it (the current layout's number field). */
export const updateEventPhoto = (client: SupabaseClient, id: string, f: EventPhotoInput, displayOrder?: number) =>
  client.from('event_photos').update({ ...photoPayload(f), ...(displayOrder === undefined ? {} : { display_order: displayOrder }) }).eq('id', id).select('id');

export const setEventPhotoFeatured = (client: SupabaseClient, id: string, featured: boolean) =>
  client.from('event_photos').update({ is_featured: featured }).eq('id', id).select('id');

export const deleteEventPhoto = (client: SupabaseClient, id: string) => client.from('event_photos').delete().eq('id', id);

export const matchesPhoto = (p: EventPhoto, query: string, featuredOnly: boolean) =>
  (!featuredOnly || p.is_featured) && (!query.trim() || (p.caption ?? '').toLowerCase().includes(query.trim().toLowerCase()));
