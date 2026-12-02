/**
 * Feature 036 — pure formatters that turn event data into compact, model-ready tool
 * results. Only what an answer needs; never emails, phone numbers, passports, dietary
 * or emergency-contact details (doc 32). Times in the event's time zone.
 */
import { EVENT_SECTIONS } from '../eventSectionMeta';
import { V2_EXTRA_SECTIONS, v2Section } from '../eventAreas';
import { findConflicts, sessionSpeakerIds, toConflictInput, type AgendaSession } from '../agenda';
import { AREA_LABELS, type ReadinessReport } from '../readiness/types';
import type { CopilotLink } from './shared';

export const DEFAULT_TZ = 'Africa/Nairobi';

export const sectionHref = (eventId: string, key: string) => `/portal/events/${eventId}/${key}`;
/** Planner pages are labelled as such ("Planner agenda"), so they never look like the attendee pages. */
const sectionLabel = (key: string) => {
  // Feature 041: Studio 2.0-only pages (Everyone) are pages Copilot can link to as well.
  const s = EVENT_SECTIONS.find((x) => x.key === key) ?? V2_EXTRA_SECTIONS.find((x) => x.key === key);
  if (!s) return key;
  // Feature 039: Copilot lives in Studio 2.0, so links use its names (App appearance, Wording…).
  const label = v2Section(s).label;
  if (label !== s.label) return label;
  return s.product === 'planner' && !/^planner/i.test(s.label) ? `Planner ${s.label.toLowerCase()}` : s.label;
};
export const sectionLink = (eventId: string, key: string): CopilotLink => ({ label: `Open ${sectionLabel(key)}`, href: sectionHref(eventId, key) });

export function fmtDay(iso: string, tz: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso));
}
export function fmtTime(iso: string, tz: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
}
/** YYYY-MM-DD in the event's time zone. */
export function dayKey(iso: string, tz: string) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
  return p;
}

export type SpeakerLite = { id: string; full_name: string | null; job_title: string | null; organization: string | null; hasBio: boolean; hasPhoto: boolean };

export function formatAgenda(sessions: AgendaSession[], speakers: SpeakerLite[], tz: string, day?: string) {
  const name = new Map(speakers.map((s) => [s.id, s.full_name || 'Unnamed speaker']));
  const list = [...sessions]
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .filter((s) => !day || dayKey(s.starts_at, tz) === day)
    .map((s) => ({
      id: s.id,
      day: dayKey(s.starts_at, tz),
      date: fmtDay(s.starts_at, tz),
      time: `${fmtTime(s.starts_at, tz)}–${fmtTime(s.ends_at, tz)}`,
      title: s.title,
      type: s.block_type ?? 'session',
      location: s.location || null,
      speakers: sessionSpeakerIds(s).map((id) => name.get(id) ?? 'Unknown speaker'),
    }));
  const days = [...new Set(sessions.map((s) => dayKey(s.starts_at, tz)))].sort();
  return { timeZone: tz, days, count: list.length, sessions: list };
}

export function formatSpeakers(speakers: SpeakerLite[], sessions: AgendaSession[]) {
  const counts = new Map<string, number>();
  for (const s of sessions) for (const id of sessionSpeakerIds(s)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return {
    count: speakers.length,
    speakers: speakers.map((s) => ({
      name: s.full_name || 'Unnamed speaker',
      title: s.job_title || null,
      organisation: s.organization || null,
      hasBio: s.hasBio,
      hasPhoto: s.hasPhoto,
      sessions: counts.get(s.id) ?? 0,
    })),
  };
}

export function formatConflicts(sessions: AgendaSession[], speakers: SpeakerLite[], event: { starts_at: string | null; ends_at: string | null }, tz: string) {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const name = new Map(speakers.map((s) => [s.id, s.full_name || 'A speaker']));
  const conflicts = findConflicts(sessions.map(toConflictInput), event);
  const seen = new Set<string>();
  const items: { reason: string; sessions: string[]; when: string }[] = [];
  for (const [id, list] of conflicts) {
    const s = byId.get(id)!;
    for (const c of list) {
      const key = c.kind === 'outside_dates' ? `out:${id}` : `${c.kind}:${[id, c.otherId].sort().join(':')}:${c.kind === 'speaker' ? c.speakerId : ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const when = `${fmtDay(s.starts_at, tz)} ${fmtTime(s.starts_at, tz)}`;
      if (c.kind === 'outside_dates') items.push({ reason: 'Outside the event’s dates', sessions: [s.title], when });
      else if (c.kind === 'location') items.push({ reason: `Same location (${c.location}) at overlapping times`, sessions: [s.title, byId.get(c.otherId)?.title ?? 'another session'], when });
      else items.push({ reason: `${name.get(c.speakerId) ?? 'A speaker'} is on both at overlapping times`, sessions: [s.title, byId.get(c.otherId)?.title ?? 'another session'], when });
    }
  }
  return { count: items.length, clashes: items };
}

export function formatReadiness(report: ReadinessReport, eventId: string) {
  const issues = report.results.filter((r) => r.status === 'issue' && r.severity !== 'optional' && r.severity !== 'info');
  return {
    headline: { not_ready: 'Not ready', ready_with_warnings: 'Ready with warnings', ready: 'Ready' }[report.headline],
    next: report.next ? { title: report.next.title, why: report.next.why } : null,
    areas: report.areas.map((a) => ({ area: AREA_LABELS[a.area], blocking: a.blocking, warnings: a.warnings, recommended: `${a.recommendedDone} of ${a.recommendedTotal}` })),
    issues: issues.map((r) => ({ severity: r.severity, title: r.title, detail: r.detail ?? null, page: r.fix && r.fix.section !== 'dashboard' ? sectionLabel(r.fix.section) : null })),
    links: [...new Set(issues.map((r) => r.fix?.section).filter((s): s is string => !!s && s !== 'dashboard'))].slice(0, 4).map((s) => sectionLink(eventId, s)),
  };
}

const STOP = new Set(['the', 'and', 'for', 'with', 'about', 'where', 'what', 'how', 'can', 'do', 'does', 'new', 'all', 'this', 'that', 'add', 'delete', 'remove', 'change', 'edit', 'update', 'send', 'create', 'set', 'page', 'manage', 'which', 'our', 'into', 'from']);
const tokens = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/** A query word matches a page word exactly, as its start (faq ~ faqs), or the page word starts it (sessions ~ session). */
const wordMatch = (q: string, w: string) => q === w || (q.length >= 3 && w.startsWith(q)) || (w.length >= 4 && q.startsWith(w));

/**
 * Matches pages by whole words in their label (strong), key and description. Planner
 * pages are offered only when the event uses Planner (demo finding: a Bendie-only event
 * was offered the Planner agenda).
 */
export function findPages(query: string, eventId: string, limit = 3, opts: { planner?: boolean } = {}): CopilotLink[] {
  const words = tokens(query).filter((w) => w.length > 2 && !STOP.has(w));
  if (!words.length) return [];
  // The Bendie Planner link page counts as a Planner page too.
  const isPlanner = (s: (typeof EVENT_SECTIONS)[number]) => s.product === 'planner' || s.key === 'bendie-planner';
  return [...EVENT_SECTIONS, ...V2_EXTRA_SECTIONS].filter((s) => s.key !== 'dashboard' && (opts.planner || !isPlanner(s)))
    .map((s) => {
      // Both names match: the Studio 2.0 one (App appearance) and the original (Hero & Branding).
      const label = tokens(`${v2Section(s).label} ${s.label}`);
      const rest = tokens(`${s.key} ${s.desc}`);
      const score = words.reduce((n, q) => n + (label.some((w) => wordMatch(q, w)) ? 3 : rest.some((w) => wordMatch(q, w)) ? 1 : 0), 0);
      return { s, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => sectionLink(eventId, x.s.key));
}
