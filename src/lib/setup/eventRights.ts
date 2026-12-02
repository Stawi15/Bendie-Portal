import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Feature 038 — can this person change the event's own settings (details, status,
 * modules, app menu)? Mirrors the `events` UPDATE policies: global admins, or
 * `is_event_host_or_organizer`. Display only: the database still decides on save.
 * `null` = the check failed (the page stays editable and the save reports any refusal).
 */
export async function canEditEventSettings(client: SupabaseClient, eventId: string, isGlobalAdmin: boolean): Promise<boolean | null> {
  if (isGlobalAdmin) return true;
  const { data, error } = await client.rpc('is_event_host_or_organizer', { ev_id: eventId });
  if (error) return null;
  return data === true;
}

export const READ_ONLY_NOTE = 'Only the event’s hosts, organisers or admins can change these settings. You can see them here.';
