/**
 * Feature 034 — readiness rules, batch 1 (doc 23; spec FR-006). Each rule is a
 * plain, deterministic check over a ReadinessData snapshot; the Copilot may
 * later explain these, never decide them. Rule ids are stable.
 *
 * Deferred (FR-007): planner.basics_drift, planner.identity_gaps,
 * attendees.access_codes (the access-code table isn't readable in the portal).
 */
import { EVENT_SECTIONS } from '../eventSectionMeta';
import { v2Section } from '../eventAreas';
import { isSectionShownByModules } from '../eventModules';
import { findConflicts, sessionSpeakerIds, toConflictInput } from '../agenda';
import { isPlannerProvisioningStale } from '../plannerProvisioningStaleness';
import { ALWAYS_RECOMMENDED, SECTION_CHECKS } from './sections';
import type { Area, ReadinessData, ReadinessRule } from './types';
import type { PlannerReadinessCounts } from '../plannerReadinessCounts';

export const DEFERRED_RULES = ['planner.basics_drift', 'planner.identity_gaps', 'attendees.access_codes'];

/** The time zone the attendee app shows times in (doc 40 M1). */
export const APP_TIMEZONE = 'Africa/Nairobi';

/** Roles that use the attendee app (every role except the portal-only `admin`). */
export const APP_ROLES = ['attendee', 'speaker', 'facilitator', 'staff', 'host', 'organizer'];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const shown = (d: ReadinessData, key: string) => isSectionShownByModules(key, d.event.portal_setup_modules ?? null);
const isPlannerEvent = (d: ReadinessData) =>
  !!d.event.planner_provisioning_status && d.event.planner_provisioning_status !== 'not_required';
const plannerReady = (d: ReadinessData) => d.event.planner_provisioning_status === 'succeeded';

const AREA_OF: Record<string, Area> = { overview: 'setup', setup: 'setup', programme: 'programme', people: 'people', logistics: 'logistics', content: 'content', utility: 'content' };

// ─── Fixed rules ────────────────────────────────────────────────────────────

const FIXED_RULES: ReadinessRule[] = [
  {
    id: 'event.basics',
    area: 'setup',
    product: 'both',
    title: 'Event name, dates and time zone',
    why: 'They appear on the event and in the app, and every time on the agenda depends on them.',
    fix: { section: 'basics' },
    severity: 'blocking',
    check: (d) => {
      const missing = [
        !d.event.name?.trim() && 'name',
        !d.event.starts_at && 'start date',
        !d.event.ends_at && 'end date',
        !d.event.timezone && 'time zone',
      ].filter(Boolean) as string[];
      return missing.length
        ? { status: 'issue', count: missing.length, detail: `Missing: ${missing.join(', ')}` }
        : { status: 'done', detail: 'Name, dates and time zone set' };
    },
  },
  {
    id: 'attendees.has_access',
    area: 'people',
    product: 'bendie',
    title: 'People who can use the app',
    why: 'Nobody can open the event in the attendee app until they’re added to it.',
    fix: { section: 'members' },
    severity: 'blocking',
    check: (d) => {
      if (!d.members) return { status: 'not_available' };
      const n = d.members.filter((m) => APP_ROLES.includes(m.role)).length;
      return n > 0
        ? { status: 'done', count: n, detail: plural(n, 'person', 'people') }
        : { status: 'issue', count: 0, title: 'Nobody can use the app yet' };
    },
  },
  {
    id: 'attendees.email',
    area: 'people',
    product: 'bendie',
    title: 'Members without an email',
    why: 'Access codes are sent by email, so these members can’t get into the app.',
    fix: { section: 'members' },
    severity: 'warning',
    check: (d) => {
      if (!d.members) return { status: 'not_available' };
      if (d.members.length === 0) return { status: 'not_applicable' };
      if (d.members.every((m) => m.hasEmail === null)) return { status: 'not_available' };
      const n = d.members.filter((m) => m.hasEmail === false).length;
      return n > 0
        ? { status: 'issue', count: n, total: d.members.length, title: `${plural(n, 'member')} without an email` }
        : { status: 'done', detail: 'Every member has an email' };
    },
  },
  {
    id: 'programme.sessions',
    area: 'programme',
    product: 'bendie',
    title: 'Agenda sessions',
    why: 'The agenda is always in the attendee app’s menu.',
    fix: { section: 'agenda' },
    severity: 'recommended',
    appliesWhen: (d) => shown(d, 'agenda'),
    check: (d) => {
      if (!d.sessions) return { status: 'not_available' };
      return d.sessions.length > 0
        ? { status: 'done', count: d.sessions.length, detail: plural(d.sessions.length, 'session') }
        : { status: 'issue', count: 0, title: 'No agenda sessions yet' };
    },
  },
  {
    id: 'programme.overlaps',
    area: 'programme',
    product: 'bendie',
    title: 'Agenda clashes',
    why: 'Two sessions in the same place, or one speaker in two places at once, confuse attendees.',
    fix: { section: 'agenda' },
    severity: 'warning',
    appliesWhen: (d) => shown(d, 'agenda'),
    check: (d) => {
      if (!d.sessions) return { status: 'not_available' };
      if (d.sessions.length === 0) return { status: 'not_applicable' };
      const conflicts = findConflicts(d.sessions.map(toConflictInput), {
        starts_at: d.event.starts_at,
        ends_at: d.event.ends_at,
      });
      const clashing = [...conflicts].filter(([, list]) => list.some((c) => c.kind !== 'outside_dates')).map(([id]) => id);
      const outside = [...conflicts].filter(([, list]) => list.some((c) => c.kind === 'outside_dates')).map(([id]) => id);
      const ids = [...new Set([...clashing, ...outside])];
      if (ids.length === 0) return { status: 'done', detail: 'No clashes' };
      const parts = [
        clashing.length && `${plural(clashing.length, 'session')} overlap in the same place or share a speaker`,
        outside.length && `${plural(outside.length, 'session')} outside the event’s dates`,
      ].filter(Boolean);
      return { status: 'issue', count: ids.length, recordIds: ids, title: `${plural(ids.length, 'session')} with a clash`, detail: parts.join('; ') };
    },
  },
  {
    id: 'programme.speakers_on_sessions',
    area: 'programme',
    product: 'bendie',
    title: 'Sessions without a speaker',
    why: 'Attendees see “No speaker” on talks that usually have one.',
    fix: { section: 'agenda' },
    severity: 'recommended',
    appliesWhen: (d) => shown(d, 'agenda'),
    check: (d) => {
      if (!d.sessions) return { status: 'not_available' };
      const talks = d.sessions.filter((s) => (s.block_type ?? 'session') === 'session');
      if (talks.length === 0) return { status: 'not_applicable' };
      const missing = talks.filter((s) => sessionSpeakerIds(s).length === 0).map((s) => s.id);
      return missing.length
        ? { status: 'issue', count: missing.length, total: talks.length, recordIds: missing, title: `${plural(missing.length, 'session')} without a speaker` }
        : { status: 'done', detail: `Every session has a speaker` };
    },
  },
  {
    id: 'speakers.profiles',
    area: 'programme',
    product: 'bendie',
    title: 'Speaker profiles',
    why: 'Attendees read speaker bios and photos in the app before choosing sessions.',
    fix: { section: 'facilitators' },
    severity: 'recommended',
    appliesWhen: (d) => shown(d, 'facilitators'),
    check: (d) => {
      if (!d.speakers) return { status: 'not_available' };
      if (d.speakers.length === 0) return { status: 'not_applicable' };
      const noBio = d.speakers.filter((s) => !s.hasBio);
      const noPhoto = d.speakers.filter((s) => !s.hasPhoto);
      const ids = [...new Set([...noBio, ...noPhoto].map((s) => s.id))];
      if (ids.length === 0) return { status: 'done', detail: `${plural(d.speakers.length, 'speaker')}, all with a bio and photo` };
      const parts = [noBio.length && `${noBio.length} without a bio`, noPhoto.length && `${noPhoto.length} without a photo`].filter(Boolean);
      return { status: 'issue', count: ids.length, total: d.speakers.length, recordIds: ids, title: `${plural(ids.length, 'speaker')} with an incomplete profile`, detail: parts.join(', ') };
    },
  },
  {
    id: 'content.emergency',
    area: 'content',
    product: 'bendie',
    title: 'Emergency contacts',
    why: 'Emergency information is always in the attendee app’s menu.',
    fix: { section: 'emergency' },
    severity: 'recommended',
    appliesWhen: (d) => shown(d, 'emergency'),
    check: (d) => {
      const n = d.counts.emergency_contacts;
      if (n === null || n === undefined) return { status: 'not_available' };
      return n > 0 ? { status: 'done', count: n, detail: plural(n, 'contact') } : { status: 'issue', count: 0, title: 'No emergency contacts yet' };
    },
  },
  {
    id: 'networking.select_options',
    area: 'people',
    product: 'bendie',
    title: 'Networking questions without options',
    why: 'Attendees can’t answer a choice question that has nothing to choose.',
    fix: { section: 'networking' },
    severity: 'warning',
    appliesWhen: (d) => shown(d, 'networking'),
    check: (d) => {
      if (!d.interestRows) return { status: 'not_available' };
      const selects = new Map<string, boolean>();
      for (const r of d.interestRows) {
        if (!/select/.test(r.question_type)) continue;
        selects.set(r.question_key, (selects.get(r.question_key) ?? false) || !!r.option_key);
      }
      if (selects.size === 0) return { status: 'not_applicable' };
      const empty = [...selects].filter(([, has]) => !has).length;
      return empty > 0
        ? { status: 'issue', count: empty, total: selects.size, title: `${plural(empty, 'choice question')} without options` }
        : { status: 'done', detail: 'Every choice question has options' };
    },
  },
  {
    id: 'planner.provisioned',
    area: 'setup',
    product: 'planner',
    title: 'Bendie Planner set up',
    why: 'Planner pages can’t be used until the event’s Planner copy is created.',
    fix: { section: 'dashboard' },
    severity: 'blocking',
    appliesWhen: isPlannerEvent,
    check: (d) => {
      const status = d.event.planner_provisioning_status;
      if (status === 'succeeded') return { status: 'done', detail: 'Set up' };
      if (status === 'failed') return { status: 'issue', title: 'Planner setup failed', detail: 'Use Retry on the event Overview.' };
      const stale = isPlannerProvisioningStale({
        planner_provisioning_status: status,
        planner_provisioning_last_attempted_at: d.event.planner_provisioning_last_attempted_at,
        created_at: d.event.created_at,
      });
      if (status === 'pending' && stale) return { status: 'issue', title: 'Planner setup didn’t start', detail: 'Use Retry on the event Overview.' };
      return { status: 'issue', title: 'Planner setup in progress', detail: stale ? 'This is taking longer than expected.' : 'Check back in a minute.' };
    },
  },
  {
    id: 'event.app_timezone',
    area: 'setup',
    product: 'bendie',
    title: 'Time zone the app can show',
    why: `The attendee app shows times in ${APP_TIMEZONE}; other time zones will look wrong to attendees.`,
    fix: { section: 'basics' },
    severity: 'warning',
    appliesWhen: (d) => !!d.event.timezone,
    check: (d) =>
      d.event.timezone === APP_TIMEZONE
        ? { status: 'done', detail: APP_TIMEZONE }
        : { status: 'issue', title: `Time zone is ${d.event.timezone}`, detail: `The app shows ${APP_TIMEZONE} times.` },
  },
  {
    id: 'visibility.public',
    area: 'setup',
    product: 'bendie',
    title: 'Who can see the event',
    why: 'Published and active events are publicly readable in the app.',
    fix: { section: 'basics' },
    severity: 'info',
    check: (d) =>
      d.event.status === 'active' || d.event.status === 'published'
        ? { status: 'done', title: 'Public', detail: 'Anyone with the app can find this event.' }
        : { status: 'done', title: 'Not public', detail: `Status: ${d.event.status}.` },
  },
];

// ─── Planner coverage (counts, not a chain) ─────────────────────────────────

function coverageRule(id: string, title: string, why: string, section: string, key: 'flightsCovered' | 'hotelsCovered' | 'groundTransportAssigned', noun: string): ReadinessRule {
  return {
    id,
    area: 'logistics',
    product: 'planner',
    title,
    why,
    fix: { section },
    severity: 'recommended',
    appliesWhen: (d) => isPlannerEvent(d) && plannerReady(d) && shown(d, section),
    check: (d) => {
      if (!d.planner) return { status: 'not_available', detail: d.planner === undefined ? 'Shown on the event Overview' : undefined };
      const total = d.planner.peopleTotal;
      const covered = d.planner[key];
      if (total === null || covered === null) return { status: 'not_available' };
      if (total === 0) return { status: 'not_applicable' };
      const missing = Math.max(0, total - covered);
      return missing > 0
        ? { status: 'issue', count: missing, total, title: `${missing} of ${total} participants have no ${noun}` }
        : { status: 'done', detail: `All ${total} participants have a ${noun}` };
    },
  };
}

type CountKey = keyof PlannerReadinessCounts;

/** "n of total still open" — not applicable while there's nothing in the module. */
function outstandingRule(id: string, area: Area, title: string, why: string, section: string, totalKey: CountKey, openKey: CountKey, issueTitle: (n: number) => string, doneText: string): ReadinessRule {
  return {
    id,
    area,
    product: 'planner',
    title,
    why,
    fix: { section },
    severity: 'recommended',
    appliesWhen: (d) => isPlannerEvent(d) && plannerReady(d) && shown(d, section),
    check: (d) => {
      if (!d.planner) return { status: 'not_available', detail: d.planner === undefined ? 'Shown on the event Overview' : undefined };
      const total = d.planner[totalKey];
      const open = d.planner[openKey];
      if (total === null || open === null) return { status: 'not_available' };
      if (total === 0) return { status: 'not_applicable' };
      return open > 0 ? { status: 'issue', count: open, total, title: issueTitle(open) } : { status: 'done', detail: doneText };
    },
  };
}

const PLANNER_RULES: ReadinessRule[] = [
  {
    id: 'planner.participants',
    area: 'logistics',
    product: 'planner',
    title: 'Planner participants',
    why: 'Flights, hotels and transport all attach to a participant.',
    fix: { section: 'planner-people' },
    severity: 'recommended',
    appliesWhen: (d) => isPlannerEvent(d) && plannerReady(d) && shown(d, 'planner-people'),
    check: (d) => {
      if (!d.planner) return { status: 'not_available', detail: d.planner === undefined ? 'Shown on the event Overview' : undefined };
      const n = d.planner.peopleTotal;
      if (n === null) return { status: 'not_available' };
      return n > 0 ? { status: 'done', count: n, detail: plural(n, 'participant') } : { status: 'issue', count: 0, title: 'No Planner participants yet' };
    },
  },
  coverageRule('planner.flights', 'Flights', 'Arrival and departure times drive pick-ups and rooming.', 'planner-logistics', 'flightsCovered', 'flight'),
  coverageRule('planner.hotels', 'Hotels', 'Everyone staying over needs a booking on file.', 'planner-logistics', 'hotelsCovered', 'hotel booking'),
  coverageRule('planner.transport', 'Ground transport', 'Participants without a vehicle may be left at the airport.', 'planner-logistics', 'groundTransportAssigned', 'ground transport'),
  // The Planner reminders today's Dashboard shows (review 034 #1), as counts.
  outstandingRule('planner.tasks', 'logistics', 'Planner tasks', 'Open tasks are work the team still has to do before the event.', 'planner-tasks', 'tasksTotal', 'tasksOutstanding', (n) => `${n} task${n === 1 ? '' : 's'} not yet completed`, 'All tasks completed'),
  outstandingRule('planner.checklist', 'logistics', 'Checklist', 'Unsourced items may be missing on the day.', 'planner-checklist', 'checklistTotal', 'checklistUnsourced', (n) => `${n} checklist item${n === 1 ? '' : 's'} not yet sourced`, 'Every item sourced'),
  outstandingRule('planner.vendors', 'logistics', 'Vendors', 'Vendor items that aren’t on site yet can hold up setup.', 'planner-vendors', 'vendorsTotal', 'vendorsNotOnSite', (n) => `${n} vendor item${n === 1 ? '' : 's'} not yet on site`, 'Every vendor item on site'),
  {
    id: 'planner.production',
    area: 'programme',
    product: 'planner',
    title: 'Production schedule',
    why: 'The run of show tells the crew what happens on stage and when.',
    fix: { section: 'planner-production' },
    severity: 'recommended',
    appliesWhen: (d) => isPlannerEvent(d) && plannerReady(d) && shown(d, 'planner-production'),
    check: (d) => {
      if (!d.planner) return { status: 'not_available', detail: d.planner === undefined ? 'Shown on the event Overview' : undefined };
      const n = d.planner.productionTotal;
      if (n === null) return { status: 'not_available' };
      return n > 0 ? { status: 'done', count: n, detail: plural(n, 'production session') } : { status: 'issue', count: 0, title: 'No production sessions yet' };
    },
  },
];

// ─── Section content (today's Dashboard check map) ──────────────────────────

/** Clearer nouns than the Dashboard's internal ones (review 034 #2); the Dashboard keeps its own. */
const NOUN_OVERRIDE: Record<string, string> = { networking: 'networking questions' };

/** Sections covered by a dedicated rule above, or not scored. */
const DEDICATED = new Set(['agenda', 'emergency', 'members']);

const SECTION_RULES: ReadinessRule[] = EVENT_SECTIONS.filter((s) => {
  const c = SECTION_CHECKS[s.key];
  return !!c && !DEDICATED.has(s.key) && (c.kind === 'field' || (c.kind === 'count' && c.scored));
}).map((s) => ({
  id: `content.${s.key}`,
  area: AREA_OF[s.area] ?? 'content',
  product: 'bendie' as const,
  // Feature 039: readiness is shown only in Studio 2.0, so it uses the Studio 2.0 names.
  title: v2Section(s).label,
  why: s.desc,
  fix: { section: s.key },
  severity: (d: ReadinessData) =>
    ALWAYS_RECOMMENDED.includes(s.key) || (d.event.portal_setup_modules ?? []).includes(s.key) ? 'recommended' : 'optional',
  appliesWhen: (d: ReadinessData) => shown(d, s.key),
  check: (d: ReadinessData) => {
    const c = SECTION_CHECKS[s.key];
    if (c.kind === 'field') return c.test(d.event) ? { status: 'done' as const, detail: 'Filled in' } : { status: 'issue' as const, detail: 'Not filled in yet' };
    if (c.kind !== 'count') return { status: 'not_applicable' as const };
    const n = d.counts[c.table];
    if (n === null || n === undefined) return { status: 'not_available' as const };
    const noun = NOUN_OVERRIDE[s.key] ?? c.noun;
    return n > 0 ? { status: 'done' as const, count: n, detail: `${n} ${noun}` } : { status: 'issue' as const, count: 0, detail: `No ${noun} yet` };
  },
}));

/** Registry order = display order within a severity, and "What's next" priority. */
export const RULES: ReadinessRule[] = [...FIXED_RULES, ...PLANNER_RULES, ...SECTION_RULES];
