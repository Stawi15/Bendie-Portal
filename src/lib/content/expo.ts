/**
 * Feature 035 — Expo directory domain module (both layouts): `expo_spaces`, the
 * exhibitors and sponsors attendees browse (NOT Planner vendors). Rows with no
 * event_id are shown on every event. CSV columns and parser moved verbatim.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { getField, parseFlexibleBoolean, type ColumnSpec, type RowResult } from '../csvImport';

export type ExpoSpace = {
  id: string;
  event_id: string | null;
  name: string;
  summary: string | null;
  image_url: string | null;
  chips: string[];
  intro: string | null;
  offering: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  is_exhibitor: boolean;
  is_sponsor: boolean;
  display_order: number;
};

export type ExpoInput = {
  name: string;
  summary: string;
  image_url: string;
  chips: string[];
  intro: string;
  offering: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  is_exhibitor: boolean;
  is_sponsor: boolean;
  is_global: boolean;
};

// Matches the live column defaults (is_exhibitor: true, is_sponsor: false).
export const EMPTY_EXPO: ExpoInput = {
  name: '', summary: '', image_url: '', chips: [], intro: '', offering: '',
  contact_name: '', contact_email: '', contact_phone: '',
  is_exhibitor: true, is_sponsor: false, is_global: false,
};

export const expoToInput = (s: ExpoSpace): ExpoInput => ({
  name: s.name, summary: s.summary ?? '', image_url: s.image_url ?? '', chips: s.chips ?? [],
  intro: s.intro ?? '', offering: s.offering ?? '',
  contact_name: s.contact_name ?? '', contact_email: s.contact_email ?? '', contact_phone: s.contact_phone ?? '',
  is_exhibitor: s.is_exhibitor, is_sponsor: s.is_sponsor, is_global: s.event_id === null,
});

export function validateExpo(f: ExpoInput): Partial<Record<keyof ExpoInput, string>> {
  return f.name.trim() ? {} : { name: 'Name is required' };
}

export const expoPayload = (f: ExpoInput, eventId: string) => ({
  name: f.name.trim(),
  summary: f.summary.trim() || null,
  image_url: f.image_url.trim() || null,
  chips: f.chips,
  intro: f.intro.trim() || null,
  offering: f.offering.trim() || null,
  contact_name: f.contact_name.trim() || null,
  contact_email: f.contact_email.trim() || null,
  contact_phone: f.contact_phone.trim() || null,
  is_exhibitor: f.is_exhibitor,
  is_sponsor: f.is_sponsor,
  event_id: f.is_global ? null : eventId,
});

/** Save & add another keeps exhibitor/sponsor (organisers enter batches of each). */
export const nextExpoInput = (f: ExpoInput): ExpoInput => ({ ...EMPTY_EXPO, is_exhibitor: f.is_exhibitor, is_sponsor: f.is_sponsor });

export const listExpo = (client: SupabaseClient, eventId: string) =>
  client
    .from('expo_spaces')
    .select('id,event_id,name,summary,image_url,chips,intro,offering,contact_name,contact_email,contact_phone,is_exhibitor,is_sponsor,display_order')
    .or(`event_id.eq.${eventId},event_id.is.null`)
    .order('display_order');

export const createExpo = (client: SupabaseClient, eventId: string, f: ExpoInput, displayOrder: number) =>
  client.from('expo_spaces').insert({ ...expoPayload(f, eventId), display_order: displayOrder }).select('id').single();

export const updateExpo = (client: SupabaseClient, eventId: string, id: string, f: ExpoInput) =>
  client.from('expo_spaces').update(expoPayload(f, eventId)).eq('id', id).select('id');

export const deleteExpo = (client: SupabaseClient, id: string) => client.from('expo_spaces').delete().eq('id', id);

export type ExpoFilters = { kind: '' | 'exhibitor' | 'sponsor'; allEvents: boolean };
export function matchesExpo(s: ExpoSpace, query: string, f: ExpoFilters = { kind: '', allEvents: false }) {
  const q = query.trim().toLowerCase();
  return (
    (!q || s.name.toLowerCase().includes(q) || (s.summary ?? '').toLowerCase().includes(q)) &&
    (!f.kind || (f.kind === 'exhibitor' ? s.is_exhibitor : s.is_sponsor)) &&
    (!f.allEvents || s.event_id === null)
  );
}

// ─── Spreadsheet import (verbatim) ──────────────────────────────────────────

export type ExpoCsvRow = {
  name: string; summary: string | null; image_url: string | null; chips: string[]; intro: string | null; offering: string | null;
  contact_name: string | null; contact_email: string | null; contact_phone: string | null; is_exhibitor: boolean; is_sponsor: boolean;
};

export const EXPO_CSV_COLUMNS: ColumnSpec[] = [
  { key: 'name', label: 'Name', required: true },
  { key: 'summary', label: 'Summary' },
  { key: 'imageUrl', label: 'Logo / Image URL' },
  { key: 'chips', label: 'Chips (comma-separated)' },
  { key: 'intro', label: 'Intro' },
  { key: 'offering', label: "What They're Offering" },
  { key: 'contactName', label: 'Contact Name' },
  { key: 'contactEmail', label: 'Contact Email' },
  { key: 'contactPhone', label: 'Contact Phone' },
  { key: 'isExhibitor', label: 'Exhibitor (true/false)' },
  { key: 'isSponsor', label: 'Sponsor (true/false)' },
];

export const EXPO_CSV_SAMPLES: Record<string, string>[] = [
  {
    name: 'TechCorp Solutions', summary: 'POS devices and merchant loans', imageUrl: '', chips: 'POS devices, Loans',
    intro: 'TechCorp helps merchants accept payments anywhere.', offering: 'Live demos of our latest POS terminal.',
    contactName: 'Amina Yusuf', contactEmail: 'amina@techcorp.com', contactPhone: '+254 700 000000', isExhibitor: 'true', isSponsor: 'false',
  },
  {
    name: 'Coastal Bank', summary: 'Headline event sponsor', imageUrl: '', chips: 'Banking',
    intro: '', offering: '', contactName: '', contactEmail: '', contactPhone: '', isExhibitor: 'false', isSponsor: 'true',
  },
];

export function parseExpoCsvRow(raw: Record<string, string>, rowIndex: number): RowResult<ExpoCsvRow> {
  const errors: string[] = [];
  const name = getField(raw, 'name');
  if (!name) errors.push('name is required');

  const exhibitorRaw = parseFlexibleBoolean(getField(raw, 'isExhibitor'));
  if (!exhibitorRaw.ok) errors.push('isExhibitor must be true or false');
  const sponsorRaw = parseFlexibleBoolean(getField(raw, 'isSponsor'));
  if (!sponsorRaw.ok) errors.push('isSponsor must be true or false');

  const chipsRaw = getField(raw, 'chips');
  const chips = chipsRaw ? chipsRaw.split(',').map((c) => c.trim()).filter(Boolean) : [];

  const email = getField(raw, 'contactEmail');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('contactEmail is not a valid email address');

  const data: ExpoCsvRow = {
    name,
    summary: getField(raw, 'summary') || null,
    image_url: getField(raw, 'imageUrl') || null,
    chips,
    intro: getField(raw, 'intro') || null,
    offering: getField(raw, 'offering') || null,
    contact_name: getField(raw, 'contactName') || null,
    contact_email: email || null,
    contact_phone: getField(raw, 'contactPhone') || null,
    // Matches the manual form's own default (is_exhibitor: true) when left blank.
    is_exhibitor: exhibitorRaw.ok ? exhibitorRaw.value ?? true : true,
    is_sponsor: sponsorRaw.ok ? sponsorRaw.value ?? false : false,
  };

  return { rowIndex, raw, data: errors.length === 0 ? data : undefined, errors };
}

/** Today's import: always this event (never all events), at the end (today: the list length). */
export async function importExpoRow(client: SupabaseClient, eventId: string, row: ExpoCsvRow, displayOrder: number) {
  const { error } = await client.from('expo_spaces').insert({ ...row, event_id: eventId, display_order: displayOrder });
  return { error: error?.message };
}
