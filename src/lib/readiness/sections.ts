import type { EventRow } from '@/lib/eventColumns';

/**
 * Feature 034 — the per-section content checks, moved unchanged from the event
 * Dashboard so the current-layout Dashboard and the readiness rules share one
 * definition (constitution II). "Has content" = at least one row (or the listed
 * fields filled); global rows (NULL event_id) count for tables in
 * GLOBAL_CAPABLE_TABLES.
 */

type Event = EventRow;

export type SectionCheck =
  | { kind: 'field'; test: (event: Event) => boolean }
  | { kind: 'count'; table: string; noun: string; scored: boolean }
  | { kind: 'none' };

/** How each section's completion is determined, keyed by EVENT_SECTIONS key. Dashboard itself is excluded. */
export const SECTION_CHECKS: Record<string, SectionCheck> = {
  basics: { kind: 'field', test: (e) => Boolean(e.description && e.location) },
  hero: { kind: 'field', test: (e) => Boolean(e.hero_title && e.hero_image_url) },
  theme: { kind: 'field', test: (e) => Boolean(e.theme_primary) },
  terminology: { kind: 'field', test: (e) => Boolean(e.facilitator_label_singular || e.theme_label) },
  facilitators: { kind: 'count', table: 'facilitators', noun: 'speakers', scored: true },
  agenda: { kind: 'count', table: 'agenda_sessions', noun: 'sessions', scored: true },
  'attendee-travel': { kind: 'count', table: 'attendee_travel_details', noun: 'travel entries', scored: false },
  activities: { kind: 'count', table: 'activities', noun: 'activities', scored: true },
  excursions: { kind: 'count', table: 'excursions', noun: 'excursions', scored: true },
  expo: { kind: 'count', table: 'expo_spaces', noun: 'exhibitors', scored: true },
  news: { kind: 'count', table: 'news_items', noun: 'articles', scored: true },
  networking: { kind: 'count', table: 'event_interest_options', noun: 'question rows', scored: true },
  faqs: { kind: 'count', table: 'faqs', noun: 'FAQs', scored: true },
  'info-center': { kind: 'count', table: 'support_contacts', noun: 'contacts', scored: true },
  emergency: { kind: 'count', table: 'emergency_contacts', noun: 'contacts', scored: true },
  gallery: { kind: 'count', table: 'posts', noun: 'photos', scored: false },
  'event-photos': { kind: 'count', table: 'event_photos', noun: 'photos', scored: false },
  games: { kind: 'count', table: 'games', noun: 'games', scored: true },
  members: { kind: 'count', table: 'event_members', noun: 'members', scored: false },
  'bendie-planner': { kind: 'none' },
  'planner-overview': { kind: 'none' },
  'planner-tasks': { kind: 'none' },
  'planner-vendors': { kind: 'none' },
  'planner-checklist': { kind: 'none' },
  'planner-people': { kind: 'none' },
  'planner-logistics': { kind: 'none' },
  'planner-production': { kind: 'none' },
  'planner-agenda': { kind: 'none' },
  files: { kind: 'none' },
  notifications: { kind: 'count', table: 'event_push_notifications', noun: 'notifications', scored: false },
  'activity-log': { kind: 'none' },
};

export const COUNTED_TABLES = Array.from(
  new Set(Object.values(SECTION_CHECKS).flatMap((c) => (c.kind === 'count' ? [c.table] : [])))
);

/** Tables with a nullable event_id where NULL means "shown on every event" — count global rows too, not just event-scoped ones. */
export const GLOBAL_CAPABLE_TABLES = new Set(['excursions', 'expo_spaces', 'news_items']);

/** Always recommended on the Dashboard (the rest only when chosen in Modules). */
export const ALWAYS_RECOMMENDED = ['hero', 'agenda', 'emergency'];
