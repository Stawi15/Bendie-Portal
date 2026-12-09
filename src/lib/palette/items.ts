/**
 * Feature 048d — the ⌘K command palette's items (doc 18 "Command palette"). Deterministic:
 * no model. Pure functions, unit-tested in items.test.ts.
 */
import { EVENT_SECTIONS, type EventSectionMeta } from '@/lib/eventSectionMeta';
import { V2_EXTRA_SECTIONS, v2Sections } from '@/lib/eventAreas';
import { PLATFORM_NAV } from '@/lib/orgNav';

export type PaletteGroup = 'Recent' | 'Go to' | 'Actions' | 'Events' | 'Records' | 'Help';
export const GROUP_ORDER: PaletteGroup[] = ['Recent', 'Go to', 'Actions', 'Events', 'Records', 'Help'];

export type PaletteItem = {
  id: string;
  group: PaletteGroup;
  label: string;
  /** Second line, e.g. the area or the event. */
  hint?: string;
  icon: string;
  /** Where it goes; omit for an `action` item. */
  href?: string;
  action?: 'create-event' | 'shortcuts' | 'go-event' | 'tour';
  /** For `tour` (Feature 065). */
  tourId?: 'studio2' | 'platform';
  /** For `go-event`. */
  eventId?: string;
  /** Extra words it matches (not shown). */
  keywords?: string[];
  /** An explanation row (doc 18: unavailable features are explained, not hidden). Not selectable. */
  note?: boolean;
};

/** Feature 064 — platform tools; the palette adds these for platform admins only. */
export const PLATFORM_DESTINATIONS: PaletteItem[] = PLATFORM_NAV.map((p) => ({
  id: `platform:${p.href}`,
  group: 'Go to' as const,
  label: p.label,
  hint: 'Platform',
  icon: p.icon,
  href: p.href,
  keywords: [...p.keywords],
}));

/** Organisation pages (Studio 2.0 names, doc 17). */
export const ORG_DESTINATIONS: PaletteItem[] = [
  { id: 'org:home', group: 'Go to', label: 'Home', hint: 'Organisation', icon: 'home', href: '/portal', keywords: ['dashboard', 'overview'] },
  { id: 'org:events', group: 'Go to', label: 'Events', hint: 'Organisation', icon: 'event', href: '/portal/events' },
  { id: 'org:people', group: 'Go to', label: 'People', hint: 'Organisation', icon: 'group', href: '/portal/people', keywords: ['members', 'staff'] },
  { id: 'org:teams', group: 'Go to', label: 'Teams', hint: 'Organisation › People', icon: 'groups', href: '/portal/teams' },
  { id: 'org:library', group: 'Go to', label: 'Library', hint: 'Organisation', icon: 'inventory_2', href: '/portal/assets', keywords: ['assets', 'images', 'media'] },
  { id: 'org:activity', group: 'Go to', label: 'Activity', hint: 'Organisation', icon: 'history', href: '/portal/activity-log', keywords: ['audit', 'log'] },
  { id: 'org:settings', group: 'Go to', label: 'Settings', hint: 'Organisation', icon: 'settings', href: '/portal/settings' },
];

const AREA_NAMES: Record<string, string> = { overview: 'Overview', setup: 'Setup', programme: 'Programme', people: 'People', logistics: 'Logistics', content: 'Content' };

export type EventSource = {
  eventId: string;
  eventName: string;
  /** The workspace's available sections (`visibleSections`), before Studio 2.0 merging. */
  sections: EventSectionMeta[];
  sectionHref: (section: EventSectionMeta) => string;
  /** The event's products, for explaining a page that isn't there. */
  products: ('bendie' | 'planner')[];
};

/** This event's pages, exactly as the Studio 2.0 sidebar lists them. */
export function eventDestinations(src: EventSource): PaletteItem[] {
  return v2Sections(src.sections).map((s) => ({
    id: `event:${s.key}`,
    group: 'Go to' as const,
    label: s.label,
    hint: `${src.eventName} › ${AREA_NAMES[s.area] ?? s.group}`,
    icon: s.icon,
    href: V2_EXTRA_SECTIONS.some((x) => x.key === s.key) ? `/portal/events/${src.eventId}/${s.key}` : src.sectionHref(s),
    keywords: [s.group, s.key.replace(/-/g, ' '), ...(s.desc ? [s.desc] : [])],
  }));
}

/** Primary actions that open the real page's "new" record (031/033 record addresses). */
export function eventActions(src: EventSource): PaletteItem[] {
  const has = (k: string) => src.sections.some((s) => s.key === k);
  const out: PaletteItem[] = [];
  if (has('facilitators')) out.push({ id: 'action:add-speaker', group: 'Actions', label: 'Add speaker', hint: src.eventName, icon: 'person_add', href: `/portal/events/${src.eventId}/facilitators?speaker=new` });
  if (has('agenda')) out.push({ id: 'action:add-session', group: 'Actions', label: 'Add session', hint: src.eventName, icon: 'add_circle', href: `/portal/events/${src.eventId}/agenda?session=new` });
  return out;
}

/**
 * Doc 18 / doc 10 #5: a page that exists in Studio but isn't available here is explained
 * (e.g. "Bendie Planner isn't enabled for this event") instead of silently missing.
 */
export function unavailableNotes(src: EventSource, query: string): PaletteItem[] {
  const q = norm(query);
  if (q.length < 3) return [];
  // Only when nothing available answers the search by name (otherwise the notes are noise).
  if (v2Sections(src.sections).some((s) => score(q, { label: s.label }) >= 40)) return [];
  const available = new Set(src.sections.map((s) => s.key));
  // A same-named page that is available (e.g. the app's Agenda) answers the search already.
  const availableLabels = new Set(src.sections.map((s) => norm(s.label)));
  const out: PaletteItem[] = [];
  for (const s of EVENT_SECTIONS) {
    if (available.has(s.key) || s.key === 'dashboard' || availableLabels.has(norm(s.label))) continue;
    if (score(q, { label: s.label, keywords: [s.key.replace(/-/g, ' '), ...(s.desc ? [s.desc] : [])] }) === 0) continue;
    const product = s.product === 'planner' || s.product === 'bendie' ? s.product : null;
    const why =
      product && !src.products.includes(product)
        ? `${product === 'planner' ? 'Bendie Planner' : 'The Bendie attendee app'} isn’t enabled for this event`
        : 'Not available to you here, or turned off in Modules & visibility';
    const label = s.product === 'planner' && !s.label.startsWith('Planner') ? `${s.label} (Bendie Planner)` : s.label;
    out.push({ id: `note:${s.key}`, group: 'Go to', label, hint: why, icon: 'info', note: true });
    if (out.length >= 2) break;
  }
  return out;
}

export const SHORTCUTS: { keys: string; what: string }[] = [
  { keys: '⌘K / Ctrl K', what: 'Open or close this palette' },
  { keys: '↑ ↓', what: 'Move through the results' },
  { keys: 'Enter', what: 'Open the highlighted result' },
  { keys: 'Esc', what: 'Close' },
];
/** Feature 065 — replay a guided tour (the tours this person can take). */
export function tourItems(tours: { id: 'studio2' | 'platform'; replayLabel: string }[]): PaletteItem[] {
  return tours.map((t) => ({ id: `help:tour:${t.id}`, group: 'Help' as const, label: t.replayLabel, icon: 'tour', action: 'tour' as const, tourId: t.id, keywords: ['tour', 'help', 'what’s new', 'whats new', 'guide'] }));
}

export const SHORTCUTS_ITEM: PaletteItem = { id: 'help:shortcuts', group: 'Help', label: 'Keyboard shortcuts', icon: 'keyboard', action: 'shortcuts', keywords: ['keys', 'help'] };

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .trim();

/** 0 = no match; higher is better. Label prefix > word start > anywhere > keyword. */
export function score(q: string, item: { label: string; keywords?: string[] }): number {
  if (!q) return 1;
  const label = norm(item.label);
  if (label === q) return 100;
  if (label.startsWith(q)) return 80;
  if (label.split(/[\s›&/-]+/).some((w) => w.startsWith(q))) return 60;
  if (label.includes(q)) return 40;
  if ((item.keywords ?? []).some((k) => norm(k).split(/\s+/).some((w) => w.startsWith(q)))) return 20;
  return 0;
}

/** Filters and orders items: by group order, then score, then their given order (stable). */
export function rankItems(items: PaletteItem[], query: string, perGroup = 8): PaletteItem[] {
  const q = norm(query);
  const scored = items.map((it, i) => ({ it, i, s: it.note ? 1 : score(q, it) })).filter((x) => x.s > 0);
  const out: PaletteItem[] = [];
  for (const g of GROUP_ORDER) {
    const inGroup = scored.filter((x) => x.it.group === g).sort((a, b) => b.s - a.s || a.i - b.i);
    out.push(...inGroup.slice(0, perGroup).map((x) => x.it));
  }
  return out;
}

// ── Recent (doc 18: the last 8 pages and records, per user, local) ─────────────────────────
export type RecentEntry = { href: string; label: string; hint?: string; icon: string };
export const RECENT_MAX = 8;
export const recentKey = (userId: string) => `bendie.palette.recent.${userId}`;

export function pushRecent(list: RecentEntry[], entry: RecentEntry): RecentEntry[] {
  return [entry, ...list.filter((e) => e.href !== entry.href)].slice(0, RECENT_MAX);
}

export const recentItems = (list: RecentEntry[]): PaletteItem[] =>
  list.map((e) => ({ id: `recent:${e.href}`, group: 'Recent' as const, label: e.label, hint: e.hint, icon: e.icon, href: e.href }));
