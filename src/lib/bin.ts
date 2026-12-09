import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Feature 066 — the bin for deleted events and organisations (migration event_org_bin.sql).
 * Deleting moves to the bin; restoring is possible for 30 days; then it's deleted for good.
 * The database decides who may do what; these wrappers turn its answers into plain messages.
 */

export const BIN_DAYS = 30;

export type BinItem = {
  kind: 'event' | 'organization';
  id: string;
  name: string;
  organization_id: string;
  organization_name: string;
  deleted_at: string;
  deleted_by_name: string | null;
  purge_at: string;
  uses_planner: boolean;
};

type Result = { ok: true } | { ok: false; message: string };

const MESSAGES: Record<string, string> = {
  forbidden: 'You don’t have permission to do that.',
  not_found: 'It isn’t there any more. Refresh the page.',
  not_in_bin: 'Only items in the bin can be deleted for good.',
  organization_in_bin: 'Its organisation is in the bin. Restore the organisation first.',
  organization_has_events: 'This organisation still has events. Delete them first (they go to the bin).',
};

/** The database's reason as a sentence that says what to do. */
export function binMessage(raw: string | undefined | null, fallback: string): string {
  const key = Object.keys(MESSAGES).find((k) => (raw ?? '').includes(k));
  return key ? MESSAGES[key] : fallback;
}

async function call(client: SupabaseClient, fn: string, args: Record<string, string>, fallback: string): Promise<Result> {
  const { error } = await client.rpc(fn, args);
  return error ? { ok: false, message: binMessage(error.message, fallback) } : { ok: true };
}

export const canDeleteEvent = async (client: SupabaseClient, eventId: string): Promise<boolean> => {
  const { data, error } = await client.rpc('can_delete_event', { p_event_id: eventId });
  return !error && data === true;
};

export const binEvent = (c: SupabaseClient, id: string) => call(c, 'bin_event', { p_event_id: id }, 'The event couldn’t be deleted. Try again.');
export const restoreEvent = (c: SupabaseClient, id: string) => call(c, 'restore_event', { p_event_id: id }, 'The event couldn’t be restored. Try again.');
export const purgeEvent = (c: SupabaseClient, id: string) => call(c, 'purge_event', { p_event_id: id }, 'The event couldn’t be deleted for good. Try again.');
export const binOrganization = (c: SupabaseClient, id: string) => call(c, 'bin_organization', { p_org_id: id }, 'The organisation couldn’t be deleted. Try again.');
export const restoreOrganization = (c: SupabaseClient, id: string) => call(c, 'restore_organization', { p_org_id: id }, 'The organisation couldn’t be restored. Try again.');
export const purgeOrganization = (c: SupabaseClient, id: string) => call(c, 'purge_organization', { p_org_id: id }, 'The organisation couldn’t be deleted for good. Try again.');

/** Clears expired items, then lists what the caller may see. */
export async function loadBin(client: SupabaseClient): Promise<{ items: BinItem[] } | { error: string }> {
  await client.rpc('purge_expired_bin');
  const { data, error } = await client.rpc('list_bin');
  if (error) return { error: 'The bin couldn’t be loaded. Try again.' };
  return { items: (data ?? []) as BinItem[] };
}

/** Whole days until an item is deleted for good (0 = today). */
export function daysLeft(purgeAt: string, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((new Date(purgeAt).getTime() - now.getTime()) / 86_400_000));
}

export function eventDeleteMessage(name: string, usesPlanner: boolean): string {
  return [
    `“${name}” goes to the bin. Nobody can open it, in Studio or the attendee app, until it’s restored. After ${BIN_DAYS} days it’s deleted for good, with its agenda, speakers, posts and photos.`,
    usesPlanner
      ? 'Its Bendie Planner side (flights, hotels, transport, tasks) isn’t deleted: it stays in Bendie Planner, and is unlinked when this event is deleted for good.'
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}
