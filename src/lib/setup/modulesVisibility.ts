import {
  EVENT_MODULES,
  getModule,
  isSectionShownByModules,
  markProductsConfigured,
  modulesForProducts,
  optionalModuleKeysForProducts,
  type ModuleProduct,
} from '@/lib/eventModules';
import { ALWAYS_RECOMMENDED, SECTION_CHECKS } from '@/lib/readiness/sections';

/**
 * Feature 038 — Modules & visibility (pure). One place that says, for each module,
 * whether the team works on it in Studio, whether attendees see it in the app, and
 * what a change will do. Module rules stay in `eventModules.ts` (FR-002); the
 * app mapping follows `context/updatedmobilefeatures.md` §1e (FR-003).
 */

/** The `events.disabled_menu_items` key each module's app switch uses. */
export const APP_MENU_KEY: Record<string, string> = {
  excursions: 'excursions',
  expo: 'expo',
  news: 'news',
  games: 'interactives',
  'event-photos': 'event_photos',
  files: 'files',
  'info-center': 'info',
};

export type AppRule = { kind: 'toggle'; menuKey: string } | { kind: 'rule'; text: string };

/** How a module shows in the attendee app: a switch, or the rule in words. */
export function appRule(moduleKey: string): AppRule {
  const menuKey = APP_MENU_KEY[moduleKey];
  if (menuKey) return { kind: 'toggle', menuKey };
  const mod = getModule(moduleKey);
  if (mod?.product === 'planner') return { kind: 'rule', text: 'Bendie Planner only, not in the app' };
  switch (moduleKey) {
    case 'agenda':
    case 'emergency':
      return { kind: 'rule', text: 'Always in the app menu' };
    case 'gallery':
    case 'faqs':
      return { kind: 'rule', text: 'Always in the app’s bottom bar' };
    case 'networking':
      return { kind: 'rule', text: 'Follows Networking in Event details' };
    case 'members':
      return { kind: 'rule', text: 'How attendees get into the app' };
    default:
      return { kind: 'rule', text: 'No separate app switch' };
  }
}

/** App items that have no Studio module. Feedback is a menu key; Chats is `events.chat_enabled`. */
export const APP_ONLY_ITEMS = [
  { key: 'feedback', label: 'Feedback', description: 'The feedback screen in the app menu.' },
  { key: 'chats', label: 'Chats', description: 'Chats and every Message button. Off also blocks new chats and messages.' },
] as const;

/** Friendly names for app items, used in the change summary. */
const APP_LABEL: Record<string, string> = {
  excursions: 'Excursions',
  expo: 'Expo directory',
  news: 'News feed',
  interactives: 'Games',
  event_photos: 'Event photos',
  files: 'Files',
  info: 'Info center',
  feedback: 'Feedback',
};

export const EVENT_STATUSES = [
  { value: 'draft', label: 'Draft', meaning: 'Only your team can see it. Attendees can’t see it yet.' },
  { value: 'published', label: 'Published', meaning: 'Attendees with access can see it in the app.' },
  { value: 'active', label: 'Live', meaning: 'The event is happening now.' },
  { value: 'completed', label: 'Completed', meaning: 'The event has ended.' },
  { value: 'archived', label: 'Archived', meaning: 'Hidden from the event lists.' },
] as const;

export function statusInfo(value: string) {
  return EVENT_STATUSES.find((s) => s.value === value) ?? { value, label: value, meaning: '' };
}

export type VisibilityState = {
  /** Optional module keys ticked for this event's products. */
  modules: string[];
  /** `events.disabled_menu_items`. */
  hiddenInApp: string[];
  chatEnabled: boolean;
  status: string;
};

export type VisibilityEvent = {
  portal_setup_modules?: string[] | null;
  disabled_menu_items?: string[] | null;
  chat_enabled?: boolean | null;
  status?: string | null;
};

/** What the page starts from: exactly what the navigation and the app show today. */
export function initialVisibility(event: VisibilityEvent, products: ModuleProduct[]): VisibilityState {
  const current = event.portal_setup_modules ?? null;
  return {
    modules: optionalModuleKeysForProducts(products).filter((k) => isSectionShownByModules(k, current)),
    hiddenInApp: [...(event.disabled_menu_items ?? [])],
    chatEnabled: event.chat_enabled ?? true,
    status: event.status ?? 'draft',
  };
}

/** The `portal_setup_modules` value to save (the Manage modules dialog's rule). */
export function nextModuleList(current: string[] | null, selected: string[], products: ModuleProduct[]): string[] {
  const available = optionalModuleKeysForProducts(products);
  // Keep choices for products this event doesn't use now, so nothing is silently lost.
  const preserved = (current ?? []).filter((k) => !available.includes(k));
  return markProductsConfigured(Array.from(new Set([...preserved, ...selected.filter((k) => available.includes(k))])), products);
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

export function isVisibilityDirty(a: VisibilityState, b: VisibilityState): boolean {
  return !sameSet(a.modules, b.modules) || !sameSet(a.hiddenInApp, b.hiddenInApp) || a.chatEnabled !== b.chatEnabled || a.status !== b.status;
}

export type VisibilityPatch = {
  portal_setup_modules?: string[];
  disabled_menu_items?: string[];
  chat_enabled?: boolean;
  status?: string;
};

/** Only the columns that changed. */
export function buildVisibilityPatch(
  event: VisibilityEvent,
  before: VisibilityState,
  after: VisibilityState,
  products: ModuleProduct[]
): VisibilityPatch {
  const patch: VisibilityPatch = {};
  if (!sameSet(before.modules, after.modules)) patch.portal_setup_modules = nextModuleList(event.portal_setup_modules ?? null, after.modules, products);
  if (!sameSet(before.hiddenInApp, after.hiddenInApp)) patch.disabled_menu_items = [...after.hiddenInApp];
  if (before.chatEnabled !== after.chatEnabled) patch.chat_enabled = after.chatEnabled;
  if (before.status !== after.status) patch.status = after.status;
  return patch;
}

/** Is this module checked by readiness at all (a scored section)? */
function isScored(key: string): boolean {
  const c = SECTION_CHECKS[key];
  return !!c && (c.kind === 'field' || (c.kind === 'count' && c.scored));
}
type ReadinessLevel = 'recommended' | 'optional' | 'off';
function readinessLevel(key: string, list: string[] | null): ReadinessLevel {
  if (!isSectionShownByModules(key, list)) return 'off';
  return ALWAYS_RECOMMENDED.includes(key) || (list ?? []).includes(key) ? 'recommended' : 'optional';
}

const listWords = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** The change summary, in words (US1/AC3, SC-002). */
export function describeChanges(
  event: VisibilityEvent,
  before: VisibilityState,
  after: VisibilityState,
  products: ModuleProduct[]
): string[] {
  const lines: string[] = [];
  const patch = buildVisibilityPatch(event, before, after, products);

  if (patch.status) {
    const s = statusInfo(after.status);
    lines.push(`Changes the status from ${statusInfo(before.status).label} to ${s.label}: ${s.meaning}`);
  }

  for (const m of modulesForProducts(products)) {
    if (m.alwaysIncluded) continue;
    const was = before.modules.includes(m.key);
    const is = after.modules.includes(m.key);
    if (!was && is) lines.push(`Adds ${m.label} to Studio (under ${m.category})`);
    if (was && !is) lines.push(`Removes ${m.label} from Studio’s menu (nothing is deleted)`);
  }

  if (patch.portal_setup_modules) {
    const oldList = event.portal_setup_modules ?? null;
    const by: Record<ReadinessLevel, string[]> = { recommended: [], optional: [], off: [] };
    for (const m of modulesForProducts(products)) {
      if (m.product !== 'bendie' || !isScored(m.key)) continue;
      const is = readinessLevel(m.key, patch.portal_setup_modules);
      if (readinessLevel(m.key, oldList) !== is) by[is].push(m.label);
    }
    // One line per outcome, so a first save doesn't list every module separately.
    if (by.recommended.length) lines.push(`Readiness will count ${listWords(by.recommended)} as recommended`);
    if (by.off.length) lines.push(`Readiness will stop checking ${listWords(by.off)}`);
    if (by.optional.length) lines.push(`Readiness will treat ${listWords(by.optional)} as optional`);
  }

  for (const key of Object.keys(APP_LABEL)) {
    const was = before.hiddenInApp.includes(key);
    const is = after.hiddenInApp.includes(key);
    if (!was && is) lines.push(`Hides ${APP_LABEL[key]} from attendees in the app`);
    if (was && !is) lines.push(`Shows ${APP_LABEL[key]} to attendees in the app`);
  }
  if (before.chatEnabled && !after.chatEnabled) lines.push('Turns off Chats: hides Chats and Message buttons in the app, and blocks new chats and messages');
  if (!before.chatEnabled && after.chatEnabled) lines.push('Turns Chats back on in the app');
  return lines;
}

/** Modules grouped by category for the products this event has (Planner modules only on Planner events). */
export function groupedModules(products: ModuleProduct[]) {
  const mods = modulesForProducts(products);
  const categories = Array.from(new Set(EVENT_MODULES.map((m) => m.category)));
  return categories
    .map((category) => ({ category, modules: mods.filter((m) => m.category === category) }))
    .filter((g) => g.modules.length > 0);
}

export const MODULES_PERMISSION_MESSAGE = 'Only the event’s hosts, organisers or admins can change its modules.';
