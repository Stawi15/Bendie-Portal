/**
 * Feature 035 — Emergency domain module (both layouts): emergency contacts and
 * safety images, in display order. Today's fields, types and messages.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export type EmergencyContact = {
  id: string;
  name: string;
  phone: string;
  type: string;
  description: string | null;
  location: string | null;
  image_url: string | null;
  display_order: number;
};
export type EmergencyImage = { id: string; image_url: string; caption: string | null; display_order: number };

export type EmergencyContactInput = { name: string; phone: string; type: string; description: string; location: string; image_url: string };
export const EMPTY_EMERGENCY_CONTACT: EmergencyContactInput = { name: '', phone: '', type: 'general', description: '', location: '', image_url: '' };

/** The current layout's list (unchanged). Only some of these are accepted by the database. */
export const CONTACT_TYPES = ['general', 'police', 'ambulance', 'fire', 'medical', 'security', 'venue'];
/**
 * The values the database's `emergency_contact_type` enum accepts (checked on the test
 * and production databases, 2026-12-01). The Studio 2.0 inspector offers only these;
 * the current layout's extra options fail on save — flagged for a fix on `main`.
 */
export const SAVEABLE_CONTACT_TYPES = ['general', 'medical', 'security'];
export const CONTACT_TYPE_LABEL = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const CONTACT_TYPE_ICON: Record<string, string> = {
  general: 'call',
  police: 'local_police',
  ambulance: 'ambulance',
  fire: 'local_fire_department',
  medical: 'medical_services',
  security: 'shield',
  venue: 'location_city',
};

/** Today's message (the current layout shows one toast for either field). */
export const CONTACT_REQUIRED = 'Name and phone are required';
export function validateEmergencyContact(f: EmergencyContactInput): Partial<Record<keyof EmergencyContactInput, string>> {
  const e: Partial<Record<keyof EmergencyContactInput, string>> = {};
  if (!f.name.trim()) e.name = CONTACT_REQUIRED;
  if (!f.phone.trim()) e.phone = CONTACT_REQUIRED;
  return e;
}

export const contactToInput = (c: EmergencyContact): EmergencyContactInput => ({
  name: c.name, phone: c.phone, type: c.type, description: c.description ?? '', location: c.location ?? '', image_url: c.image_url ?? '',
});

export const contactPayload = (f: EmergencyContactInput) => ({
  name: f.name.trim(),
  phone: f.phone.trim(),
  type: f.type,
  description: f.description || null,
  location: f.location || null,
  image_url: f.image_url || null,
});

export const listEmergency = (client: SupabaseClient, eventId: string, signal: AbortSignal) =>
  Promise.all([
    client.from('emergency_contacts').select('id,name,phone,type,description,location,image_url,display_order').eq('event_id', eventId).order('display_order').abortSignal(signal),
    client.from('emergency_images').select('id,image_url,caption,display_order').eq('event_id', eventId).order('display_order').abortSignal(signal),
  ]);

export const createEmergencyContact = (client: SupabaseClient, eventId: string, f: EmergencyContactInput, displayOrder: number) =>
  client.from('emergency_contacts').insert({ ...contactPayload(f), display_order: displayOrder, event_id: eventId }).select('id').single();
/** `displayOrder` only when the caller edits it (the current layout's hidden field). */
export const updateEmergencyContact = (client: SupabaseClient, id: string, f: EmergencyContactInput, displayOrder?: number) =>
  client.from('emergency_contacts').update({ ...contactPayload(f), ...(displayOrder === undefined ? {} : { display_order: displayOrder }) }).eq('id', id).select('id');
export const deleteEmergencyContact = (client: SupabaseClient, id: string) => client.from('emergency_contacts').delete().eq('id', id);

export const IMAGE_REQUIRED = 'Image URL is required';
export const createEmergencyImage = (client: SupabaseClient, eventId: string, imageUrl: string, caption: string, displayOrder: number) =>
  client.from('emergency_images').insert({ event_id: eventId, image_url: imageUrl.trim(), caption: caption || null, display_order: displayOrder }).select('id').single();
export const updateEmergencyImageCaption = (client: SupabaseClient, id: string, caption: string) =>
  client.from('emergency_images').update({ caption: caption.trim() || null }).eq('id', id).select('id');
export const deleteEmergencyImage = (client: SupabaseClient, id: string) => client.from('emergency_images').delete().eq('id', id);

export function matchesContact(c: EmergencyContact, query: string, type: string) {
  const q = query.trim().toLowerCase();
  return (!q || c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q) || (c.location ?? '').toLowerCase().includes(q)) && (!type || c.type === type);
}
