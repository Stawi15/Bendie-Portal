/**
 * Feature 035 — Info centre domain module (both layouts): the welcome message
 * (`info_content`: a shared default with event_id null, optionally overridden per
 * event) and support contacts, including the one contact shown on the app's
 * access screen ("Contact Organizer"). Sequences and messages moved verbatim.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

// ─── Welcome message ────────────────────────────────────────────────────────

export type InfoContentRow = { id: string; event_id: string | null; bullets: string[] };

export async function loadWelcome(client: SupabaseClient, eventId: string) {
  const { data, error } = await client.from('info_content').select('id,event_id,bullets').or(`event_id.eq.${eventId},event_id.is.null`);
  if (error) return { error };
  const rows = (data ?? []) as InfoContentRow[];
  return { eventRow: rows.find((r) => r.event_id === eventId) ?? null, globalRow: rows.find((r) => r.event_id === null) ?? null };
}

export const cleanBullets = (bullets: string[]) => bullets.map((b) => b.trim()).filter(Boolean);
export const WELCOME_EMPTY = 'Add at least one bullet';

/** Updates the event's own version, or creates it (leaving the shared default untouched). */
export const saveWelcome = (client: SupabaseClient, eventId: string, eventRow: InfoContentRow | null, bullets: string[]) =>
  eventRow
    ? client.from('info_content').update({ bullets }).eq('id', eventRow.id)
    : client.from('info_content').insert({ event_id: eventId, bullets });

export const revertWelcome = (client: SupabaseClient, eventRow: InfoContentRow) => client.from('info_content').delete().eq('id', eventRow.id);

// ─── Support contacts ───────────────────────────────────────────────────────

export type SupportContact = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  contact_group: string | null;
  display_order: number;
  show_on_access_screen: boolean;
};

export type SupportContactInput = {
  name: string;
  email: string;
  phone: string;
  avatar_url: string;
  contact_group: string;
  /** Feature 025: the one contact shown on the app's "Contact Organizer" alert, before sign-in. */
  show_on_access_screen: boolean;
};

export const EMPTY_SUPPORT_CONTACT: SupportContactInput = { name: '', email: '', phone: '', avatar_url: '', contact_group: '', show_on_access_screen: false };

export const supportToInput = (c: SupportContact): SupportContactInput => ({
  name: c.name, email: c.email ?? '', phone: c.phone ?? '', avatar_url: c.avatar_url ?? '', contact_group: c.contact_group ?? '', show_on_access_screen: c.show_on_access_screen,
});

export const groupOf = (c: Pick<SupportContact, 'contact_group'>) => c.contact_group ?? 'General';

export const ACCESS_NEEDS_REACH = 'Add a phone number or an email before showing this contact on the access screen.';
export function validateSupportContact(f: SupportContactInput): Partial<Record<keyof SupportContactInput, string>> {
  const e: Partial<Record<keyof SupportContactInput, string>> = {};
  if (!f.name.trim()) e.name = 'Name is required';
  // Feature 025 (FR-003): the app's Call/Email buttons need at least one of these.
  if (f.show_on_access_screen && !f.phone.trim() && !f.email.trim()) e.show_on_access_screen = ACCESS_NEEDS_REACH;
  return e;
}

export const listSupportContacts = (client: SupabaseClient, eventId: string) =>
  client
    .from('support_contacts')
    .select('id,name,email,phone,avatar_url,contact_group,display_order,show_on_access_screen')
    .eq('event_id', eventId)
    .order('contact_group')
    .order('display_order');

/** Postgres unique violation — here, the one-access-contact-per-event index. */
const isUniqueViolation = (error: { code?: string } | null) => error?.code === '23505';

export type SaveSupportResult = { ok: true; id: string } | { ok: false; message: string; refresh: boolean };

/**
 * Today's save sequence (Feature 025): untick the current access-screen contact first
 * (so the one-per-event index never sees two), save, and on failure put it back.
 * `.select('id')`: a permission rule can skip a write without an error (zero rows),
 * so rows are counted, not just errors. The caller confirms the replacement first.
 */
export async function saveSupportContact(
  client: SupabaseClient,
  args: { eventId: string; editingId: string | null; form: SupportContactInput; displayOrder: number; replacing: SupportContact | null },
  friendly: (e: unknown) => string
): Promise<SaveSupportResult> {
  const { form, replacing } = args;
  const payload = {
    name: form.name.trim(),
    email: form.email || null,
    phone: form.phone || null,
    avatar_url: form.avatar_url || null,
    contact_group: form.contact_group || null,
    display_order: args.displayOrder,
    show_on_access_screen: form.show_on_access_screen,
  };
  const noPermission = 'You don’t have permission to change this event’s contacts.';

  if (replacing) {
    const { data: unticked, error } = await client.from('support_contacts').update({ show_on_access_screen: false }).eq('id', replacing.id).select('id');
    if (error || !unticked?.length) return { ok: false, message: error ? friendly(error) : noPermission, refresh: false };
  }

  const { data: savedRows, error } = args.editingId
    ? await client.from('support_contacts').update(payload).eq('id', args.editingId).select('id')
    : await client.from('support_contacts').insert({ ...payload, event_id: args.eventId }).select('id');
  const saved = !error && (savedRows?.length ?? 0) > 0;

  if (!saved) {
    // Put the previous access-screen contact back (best effort) so the event isn't left without one.
    if (replacing) await client.from('support_contacts').update({ show_on_access_screen: true }).eq('id', replacing.id);
    if (error && isUniqueViolation(error)) {
      return { ok: false, message: 'Another contact is already on the access screen — the list has been refreshed. Try again.', refresh: true };
    }
    return { ok: false, message: error ? friendly(error) : noPermission, refresh: false };
  }
  return { ok: true, id: (savedRows as { id: string }[])[0].id };
}

export const deleteSupportContact = (client: SupabaseClient, id: string) => client.from('support_contacts').delete().eq('id', id);

export function matchesSupport(c: SupportContact, query: string, group: string) {
  const q = query.trim().toLowerCase();
  return (
    (!q || c.name.toLowerCase().includes(q) || (c.email ?? '').toLowerCase().includes(q) || (c.phone ?? '').toLowerCase().includes(q)) &&
    (!group || groupOf(c) === group)
  );
}
