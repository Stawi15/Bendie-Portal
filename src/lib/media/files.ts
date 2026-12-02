/**
 * Feature 037 — event Files domain module, both layouts: documents attendees download,
 * in the `event-files` bucket under `<organisation>/<event>/`. Today's naming rules,
 * 1-hour links and replace-on-same-name upload (the Studio 2.0 page asks first).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export const BUCKET = 'event-files';
export const SIGNED_URL_TTL = 60 * 60; // 1 hour — long enough for an organiser to open/share a link

export type EventFile = { name: string; size: number | null; mimetype: string | null; updatedAt: string | null };

export function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9.\-_ ]/g, '_');
}

export function formatSize(bytes: number | null): string {
  if (bytes === null) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function extensionOf(name: string): string {
  const parts = name.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : 'FILE';
}

export const folderFor = (organizationId: string | null | undefined, eventId: string | null | undefined) =>
  organizationId && eventId ? `${organizationId}/${eventId}` : null;

export async function listFiles(client: SupabaseClient, folder: string): Promise<{ data: EventFile[]; error?: undefined } | { data?: undefined; error: unknown }> {
  const { data, error } = await client.storage.from(BUCKET).list(folder, { sortBy: { column: 'name', order: 'asc' } });
  if (error) return { error };
  return {
    data: (data ?? [])
      .filter((f) => f.id !== null) // storage.list() returns a placeholder row for the "folder" itself when empty
      .map((f) => ({ name: f.name, size: f.metadata?.size ?? null, mimetype: f.metadata?.mimetype ?? null, updatedAt: f.updated_at })),
  };
}

/** Re-uploading the same (sanitised) name replaces the file (e.g. an updated sponsor deck). */
export const uploadFile = (client: SupabaseClient, folder: string, file: File) =>
  client.storage.from(BUCKET).upload(`${folder}/${sanitizeFileName(file.name)}`, file, { contentType: file.type || undefined, upsert: true });

export const fileLink = (client: SupabaseClient, folder: string, name: string) =>
  client.storage.from(BUCKET).createSignedUrl(`${folder}/${name}`, SIGNED_URL_TTL);

export const removeFile = (client: SupabaseClient, folder: string, name: string) => client.storage.from(BUCKET).remove([`${folder}/${name}`]);

/** Whether an upload would replace an existing file (compares sanitised names). */
export const replacesExisting = (fileName: string, files: EventFile[]) => files.some((f) => f.name === sanitizeFileName(fileName));

export function matchesFile(f: EventFile, query: string, type: string) {
  return (!query.trim() || f.name.toLowerCase().includes(query.trim().toLowerCase())) && (!type || extensionOf(f.name) === type);
}
