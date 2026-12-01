/**
 * Feature 035 — News feed domain module (both layouts). Rows with no event_id are
 * shown on every event. The app reads published_at newest first (display_order is
 * unused for news). CSV columns and parser moved verbatim.
 *
 * Times: the Studio 2.0 inspector uses the local-time helpers below. The current
 * layout keeps its own UTC conversion (a known bug: re-saving outside UTC shifts the
 * published time), to be fixed on a branch from main — not changed here.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { getField, parseFlexibleBoolean, parseFlexibleDate, type ColumnSpec, type RowResult } from '../csvImport';
import { toLocal } from '../agenda';

export type NewsItem = {
  id: string;
  event_id: string | null;
  title: string;
  summary: string | null;
  body: string | null;
  themes: string[];
  image_url: string | null;
  is_featured: boolean;
  registration_url: string | null;
  read_time_minutes: number | null;
  published_at: string;
};

export type NewsInput = {
  title: string;
  summary: string;
  body: string;
  themes: string[];
  image_url: string;
  is_featured: boolean;
  registration_url: string;
  read_time_minutes: string;
  /** datetime-local value. */
  published_at: string;
  is_global: boolean;
};

/** Local "now" for a datetime-local input (the Studio 2.0 inspector). */
export const nowLocal = () => toLocal(new Date().toISOString());

export const emptyNews = (published_at: string): NewsInput => ({
  title: '', summary: '', body: '', themes: [], image_url: '',
  is_featured: false, registration_url: '', read_time_minutes: '',
  published_at, is_global: false,
});

/** `toLocalInput` lets each layout keep its own conversion (see the note above). */
export const newsToInput = (n: NewsItem, toLocalInput: (iso: string) => string = toLocal): NewsInput => ({
  title: n.title, summary: n.summary ?? '', body: n.body ?? '', themes: n.themes ?? [],
  image_url: n.image_url ?? '', is_featured: n.is_featured,
  registration_url: n.registration_url ?? '', read_time_minutes: n.read_time_minutes?.toString() ?? '',
  published_at: toLocalInput(n.published_at), is_global: n.event_id === null,
});

export function validateNews(f: NewsInput): Partial<Record<keyof NewsInput, string>> {
  return f.title.trim() ? {} : { title: 'Title is required' };
}

export const newsPayload = (f: NewsInput, eventId: string) => ({
  title: f.title.trim(),
  summary: f.summary.trim() || null,
  body: f.body.trim() || null,
  themes: f.themes,
  image_url: f.image_url.trim() || null,
  is_featured: f.is_featured,
  registration_url: f.registration_url.trim() || null,
  read_time_minutes: f.read_time_minutes ? parseInt(f.read_time_minutes) : null,
  published_at: f.published_at ? new Date(f.published_at).toISOString() : new Date().toISOString(),
  event_id: f.is_global ? null : eventId,
});

export const listNews = (client: SupabaseClient, eventId: string) =>
  client
    .from('news_items')
    .select('id,event_id,title,summary,body,themes,image_url,is_featured,registration_url,read_time_minutes,published_at')
    .or(`event_id.eq.${eventId},event_id.is.null`)
    .order('published_at', { ascending: false });

export const createNews = (client: SupabaseClient, eventId: string, f: NewsInput) =>
  client.from('news_items').insert(newsPayload(f, eventId)).select('id').single();
export const updateNews = (client: SupabaseClient, eventId: string, id: string, f: NewsInput) =>
  client.from('news_items').update(newsPayload(f, eventId)).eq('id', id).select('id');
export const setNewsFeatured = (client: SupabaseClient, id: string, featured: boolean) =>
  client.from('news_items').update({ is_featured: featured }).eq('id', id).select('id');
export const deleteNews = (client: SupabaseClient, id: string) => client.from('news_items').delete().eq('id', id);

export type NewsFilters = { featured: boolean; allEvents: boolean };
export function matchesNews(n: NewsItem, query: string, f: NewsFilters = { featured: false, allEvents: false }) {
  const q = query.trim().toLowerCase();
  return (
    (!q || n.title.toLowerCase().includes(q) || (n.summary ?? '').toLowerCase().includes(q) || n.themes.some((t) => t.toLowerCase().includes(q))) &&
    (!f.featured || n.is_featured) &&
    (!f.allEvents || n.event_id === null)
  );
}

// ─── Spreadsheet import (verbatim) ──────────────────────────────────────────

/**
 * `isGlobal` is intentionally not a CSV column: imported rows always belong to the
 * current event, so a CSV mistake can't fan a bad row out to every other event.
 */
export type NewsCsvRow = {
  title: string; summary: string | null; body: string | null; themes: string[]; image_url: string | null;
  is_featured: boolean; registration_url: string | null; read_time_minutes: number | null; published_at: string;
};

export const NEWS_CSV_COLUMNS: ColumnSpec[] = [
  { key: 'title', label: 'Title', required: true },
  { key: 'summary', label: 'Summary' },
  { key: 'body', label: 'Body' },
  { key: 'themes', label: 'Themes (comma-separated)' },
  { key: 'imageUrl', label: 'Image URL' },
  { key: 'isFeatured', label: 'Featured (true/false)' },
  { key: 'registrationUrl', label: 'Registration URL' },
  { key: 'readTimeMinutes', label: 'Read Time (minutes)' },
  { key: 'publishedAt', label: 'Published At (YYYY-MM-DD)' },
];

export const NEWS_CSV_SAMPLES: Record<string, string>[] = [
  {
    title: 'Welcome to the Conference', summary: 'Kickoff details and what to expect', body: 'We are thrilled to welcome you...',
    themes: 'Welcome', imageUrl: '', isFeatured: 'true', registrationUrl: '', readTimeMinutes: '2', publishedAt: '2026-08-01',
  },
  {
    title: 'Shuttle Departure Update', summary: 'Updated pickup times for the airport shuttle', body: 'Please note the revised schedule...',
    themes: 'Logistics', imageUrl: '', isFeatured: 'false', registrationUrl: '', readTimeMinutes: '', publishedAt: '2026-08-02',
  },
];

export function parseNewsCsvRow(raw: Record<string, string>, rowIndex: number): RowResult<NewsCsvRow> {
  const errors: string[] = [];
  const title = getField(raw, 'title');
  if (!title) errors.push('title is required');

  const featuredRaw = parseFlexibleBoolean(getField(raw, 'isFeatured'));
  if (!featuredRaw.ok) errors.push('isFeatured must be true or false');

  const readTimeRaw = getField(raw, 'readTimeMinutes');
  let readTimeMinutes: number | null = null;
  if (readTimeRaw) {
    const parsed = parseInt(readTimeRaw, 10);
    if (isNaN(parsed) || parsed < 0) errors.push('readTimeMinutes must be a non-negative number');
    else readTimeMinutes = parsed;
  }

  const publishedRaw = getField(raw, 'publishedAt');
  let publishedAt = new Date().toISOString();
  if (publishedRaw) {
    const parsed = parseFlexibleDate(publishedRaw);
    if (!parsed) errors.push('publishedAt is not a recognizable date');
    else publishedAt = parsed.toISOString();
  }

  const themesRaw = getField(raw, 'themes');
  const themes = themesRaw ? themesRaw.split(',').map((t) => t.trim()).filter(Boolean) : [];

  const data: NewsCsvRow = {
    title,
    summary: getField(raw, 'summary') || null,
    body: getField(raw, 'body') || null,
    themes,
    image_url: getField(raw, 'imageUrl') || null,
    is_featured: featuredRaw.ok ? featuredRaw.value ?? false : false,
    registration_url: getField(raw, 'registrationUrl') || null,
    read_time_minutes: readTimeMinutes,
    published_at: publishedAt,
  };

  return { rowIndex, raw, data: errors.length === 0 ? data : undefined, errors };
}

export async function importNewsRow(client: SupabaseClient, eventId: string, row: NewsCsvRow) {
  const { error } = await client.from('news_items').insert({ ...row, event_id: eventId });
  return { error: error?.message };
}
