/**
 * Feature 030 — the Studio 2.0 event sidebar's areas (IA doc 17). DISPLAY ONLY:
 * never consulted by availability, routing or permissions (those stay in
 * `useEventWorkspace`). Each `EVENT_SECTIONS` entry carries one `area`.
 */
import type { EventSectionMeta } from '@/lib/eventSectionMeta';

export type EventArea =
  'overview' | 'setup' | 'programme' | 'people' | 'logistics' | 'content' | 'utility';

/** Sidebar order of the main areas. `utility` pages live in the sidebar footer. */
export const EVENT_AREA_ORDER: Exclude<EventArea, 'utility'>[] = [
  'overview',
  'setup',
  'programme',
  'people',
  'logistics',
  'content',
];

export const EVENT_AREA_LABELS: Record<EventArea, string> = {
  overview: 'Overview',
  setup: 'Setup',
  programme: 'Programme',
  people: 'People',
  logistics: 'Logistics',
  content: 'Content',
  utility: 'Utilities',
};

export const EVENT_AREA_ICONS: Record<EventArea, string> = {
  overview: 'dashboard',
  setup: 'tune',
  programme: 'calendar_month',
  people: 'groups',
  logistics: 'luggage',
  content: 'article',
  utility: 'more_horiz',
};

export type EventAreaGroup = {
  area: Exclude<EventArea, 'utility'>;
  label: string;
  icon: string;
  sections: EventSectionMeta[];
};

/** Groups already-available sections by area, in sidebar order; empty areas are dropped. */
export function groupSectionsByArea(sections: EventSectionMeta[]): {
  areas: EventAreaGroup[];
  utilities: EventSectionMeta[];
} {
  const areas = EVENT_AREA_ORDER.map((area) => ({
    area,
    label: EVENT_AREA_LABELS[area],
    icon: EVENT_AREA_ICONS[area],
    sections: sections.filter((s) => s.area === area),
  })).filter((g) => g.sections.length > 0);
  return { areas, utilities: sections.filter((s) => s.area === 'utility') };
}

/*
 * Feature 039 — Studio 2.0 names for the Setup journey (doc 17): Event details → App
 * appearance → Wording. Theme Colours is part of App appearance, so it isn't its own
 * step; its address still works and shows App appearance. Display only, v2 only: the
 * section keys, routes and the current layout are unchanged.
 */
export const V2_SECTION_LABELS: Record<string, string> = {
  basics: 'Event details',
  hero: 'App appearance',
  terminology: 'Wording',
  // Not listed in the v2 navigation (part of App appearance); used where a check or link names it.
  theme: 'App colours',
};
/** Section → the v2 page it is part of. */
// Feature 046: the Planner agenda and Production fold into Run of show (both pages stay reachable from it).
export const V2_MERGED: Record<string, string> = { theme: 'hero', 'planner-agenda': 'run-of-show', 'planner-production': 'run-of-show' };

/**
 * Feature 052 — the page that links an event to a Planner event and syncs members, agenda and
 * travel is set-up, not a product switch: in Studio 2.0 it's "Planner link & sync" with a link
 * icon, under Setup (it was a footer item called "Bendie Planner" with a ⇄ icon).
 */
const V2_SECTION_OVERRIDES: Record<string, Partial<Pick<EventSectionMeta, 'label' | 'icon' | 'area'>>> = {
  'bendie-planner': { label: 'Planner link & sync', icon: 'link', area: 'setup' },
};

export function v2Section(section: EventSectionMeta): EventSectionMeta {
  const label = V2_SECTION_LABELS[section.key];
  const over = V2_SECTION_OVERRIDES[section.key];
  if (!label && !over) return section;
  return { ...section, ...over, ...(label ? { label } : {}) };
}
/**
 * Feature 041 — Studio 2.0-only pages that are not event sections (no availability
 * gating of their own; each reads through today's checks). Listed first in their area,
 * and only when that area has at least one available section.
 */
export type V2ExtraSection = EventSectionMeta & {
  /** Where in its area: first, or after every other entry. */
  position: 'first' | 'last';
  /** Shown only when this section is available too (e.g. Planner pages need Participants). */
  showWith?: string;
};
export const V2_EXTRA_SECTIONS: V2ExtraSection[] = [
  {
    key: 'everyone',
    label: 'Everyone',
    desc: 'Everyone at this event, in the app and in Bendie Planner',
    icon: 'diversity_3',
    badgeBg: 'bg-sky-100',
    badgeFg: 'text-sky-600',
    product: 'shared',
    group: 'People',
    area: 'people',
    position: 'first',
  },
  // Feature 042 — Bendie Planner team access as its own page (doc 17).
  {
    key: 'team-access',
    label: 'Team & access',
    desc: 'Who works inside Bendie Planner for this event, and what each person can do',
    icon: 'admin_panel_settings',
    badgeBg: 'bg-orange-50',
    badgeFg: 'text-orange-600',
    product: 'planner',
    group: 'People',
    area: 'people',
    position: 'last',
    showWith: 'planner-people',
  },
  // Feature 046 — the Planner agenda and Production on one timeline (doc 17).
  {
    key: 'run-of-show',
    label: 'Run of show',
    desc: 'The Planner agenda and production on one timeline per day',
    icon: 'view_timeline',
    badgeBg: 'bg-orange-50',
    badgeFg: 'text-orange-600',
    product: 'planner',
    group: 'Programme',
    area: 'programme',
    position: 'last',
    showWith: 'planner-agenda',
  },
];
export const v2ExtraSection = (key: string | null) => (key ? (V2_EXTRA_SECTIONS.find((s) => s.key === key) ?? null) : null);

/** The sections the v2 navigation lists, with v2 names. */
export function v2Sections(sections: EventSectionMeta[]): EventSectionMeta[] {
  const out = sections.filter((s) => !V2_MERGED[s.key]).map(v2Section);
  for (const extra of V2_EXTRA_SECTIONS) {
    // showWith is checked against the available sections (a merged one still counts).
    if (extra.showWith && !sections.some((s) => s.key === extra.showWith)) continue;
    const first = out.findIndex((s) => s.area === extra.area);
    if (first < 0) continue;
    if (extra.position === 'first') out.splice(first, 0, extra);
    else out.splice(out.map((s) => s.area).lastIndexOf(extra.area) + 1, 0, extra);
  }
  return out;
}
/** The section v2 highlights for a route (a merged page highlights its host). */
export function v2ActiveKey(key: string | null): string | null {
  return key ? (V2_MERGED[key] ?? key) : key;
}
/**
 * Previous/next for v2: never land on a merged step, and on a merged page use the
 * host's neighbours. `journey` is the workspace's step order.
 */
export function v2Steps(
  journey: EventSectionMeta[],
  activeKey: string | null,
  previous: EventSectionMeta | null,
  next: EventSectionMeta | null
): { previous: EventSectionMeta | null; next: EventSectionMeta | null } {
  const walk = (from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < journey.length; i += dir) if (!V2_MERGED[journey[i].key]) return journey[i];
    return null;
  };
  const at = (key: string) => journey.findIndex((s) => s.key === key);
  if (activeKey && V2_MERGED[activeKey]) {
    const host = at(V2_MERGED[activeKey]);
    if (host >= 0) return { previous: walk(host, -1), next: walk(host, 1) };
  }
  return {
    previous: previous && V2_MERGED[previous.key] ? walk(at(previous.key), -1) : previous,
    next: next && V2_MERGED[next.key] ? walk(at(next.key), 1) : next,
  };
}
