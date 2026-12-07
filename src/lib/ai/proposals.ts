/**
 * Feature 059 (Phase 9a) — Copilot change proposals: the pure rules (unit tested). The model asks
 * for changes through a proposal tool; these functions decide what may become a proposal: only
 * the allowed fields, only records of this event (speakers matched by name on the server), only
 * values that actually change, within length limits, and only text grounded in what the
 * organiser wrote in the conversation (doc 30: bios "only text the organiser supplies").
 */
import { normaliseForMatch } from './documentImport';

export type ProposalKind = 'speakers' | 'faqs' | 'event_details';
export type ProposalItem = {
  /** Stable key within the proposal (the client ticks items by it). */
  id: string;
  /** The record changed; null for a new record (FAQs). */
  recordId: string | null;
  label: string;
  before: Record<string, string>;
  after: Record<string, string>;
  /** The record's updated_at when proposed (stale check); null for new records. */
  version: string | null;
};
export type Built = { items: ProposalItem[]; skipped: string[] };
/** What the drawer shows (shared by the server and the browser). */
export type ProposalView = {
  id: string;
  kind: ProposalKind;
  summary: string;
  status: 'pending' | 'applied' | 'rejected' | 'stale' | 'failed' | 'undone';
  items: ProposalItem[];
  skipped?: string[];
  decidedAt?: string | null;
  canUndo?: boolean;
};

export const SPEAKER_FIELDS: Record<string, { label: string; max: number }> = {
  bio: { label: 'Bio', max: 2000 },
  job_title: { label: 'Job title', max: 120 },
  organization: { label: 'Organisation', max: 120 },
};
export const EVENT_FIELDS: Record<string, { label: string; max: number }> = {
  description: { label: 'Description', max: 4000 },
  location: { label: 'Location', max: 200 },
};
export const FAQ_FIELDS: Record<string, { label: string; max: number }> = {
  section: { label: 'Section', max: 80 },
  question: { label: 'Question', max: 300 },
  answer: { label: 'Answer', max: 2000 },
};
export const FIELD_LABELS: Record<ProposalKind, Record<string, { label: string; max: number }>> = {
  speakers: SPEAKER_FIELDS,
  faqs: FAQ_FIELDS,
  event_details: EVENT_FIELDS,
};
export const MAX_ITEMS = 20;
export const UNDO_HOURS = 24;

const STOP = new Set('about after also and are been being both but can could does each from have into its more most must other our over same should some such than that the their them then there these they this those through very was were what when where which while who will with would your yours'.split(' '));

/** Share of a text's significant words (4+ letters, not common words) found in the source. */
export function groundedShare(value: string, source: string): number {
  const words = normaliseForMatch(value)
    .split(' ')
    .filter((w) => w.length >= 4 && !STOP.has(w));
  if (!words.length) return 1;
  const src = new Set(normaliseForMatch(source).split(' '));
  return words.filter((w) => src.has(w)).length / words.length;
}
export const GROUNDED = 0.6;

/** Field names models use instead of ours ("title", "company"…). */
const SPEAKER_ALIASES: Record<string, string> = {
  title: 'job_title', jobTitle: 'job_title', job: 'job_title', role: 'job_title', position: 'job_title',
  company: 'organization', organisation: 'organization', org: 'organization', employer: 'organization',
  biography: 'bio', about: 'bio', description: 'bio', text: 'bio', new_bio: 'bio', newBio: 'bio', bio_text: 'bio', profile: 'bio', summary: 'bio',
};
const EVENT_ALIASES: Record<string, string> = { venue: 'location', place: 'location', about: 'description', summary: 'description' };
function aliased(o: Record<string, unknown>, map: Record<string, string>): Record<string, unknown> {
  const out = { ...o };
  for (const [from, to] of Object.entries(map)) if (out[to] == null && out[from] != null) out[to] = out[from];
  return out;
}

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '');
const same = (a: string | null | undefined, b: string) => (a ?? '').trim() === b.trim();
const nameKey = (s: string | null | undefined) => normaliseForMatch(s ?? '');

export type SpeakerRow = { id: string; full_name: string | null; job_title: string | null; organization: string | null; bio: string | null; updated_at: string | null };

/** Speaker changes: matched by name; only bio, job title and organisation; grounded text. */
export function buildSpeakerProposal(speakers: SpeakerRow[], updates: unknown, source: string): Built {
  const items: ProposalItem[] = [];
  const skipped: string[] = [];
  const byName = new Map(speakers.map((s) => [nameKey(s.full_name), s]));
  // Exact name first; otherwise a name whose words all appear in exactly one speaker's name ("Leila").
  const find = (name: string) => {
    const exact = byName.get(nameKey(name));
    if (exact) return exact;
    const words = nameKey(name).split(' ').filter(Boolean);
    if (!words.length) return undefined;
    const hits = speakers.filter((s) => {
      const own = nameKey(s.full_name).split(' ');
      return words.every((w) => own.includes(w));
    });
    return hits.length === 1 ? hits[0] : undefined;
  };
  for (const raw of (Array.isArray(updates) ? updates : []).slice(0, MAX_ITEMS)) {
    const u = aliased((raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, SPEAKER_ALIASES);
    const name = clean(u.name, 120);
    const sp = find(name);
    if (!sp) {
      skipped.push(`${name || 'A speaker'} isn’t in Speakers.`);
      continue;
    }
    const before: Record<string, string> = {};
    const after: Record<string, string> = {};
    for (const [field, spec] of Object.entries(SPEAKER_FIELDS)) {
      const v = clean(u[field], spec.max);
      if (!v || same(sp[field as keyof SpeakerRow] as string | null, v)) continue;
      const own = [sp.full_name, sp.job_title, sp.organization].filter(Boolean).join(' ');
      if (groundedShare(v, `${source}\n${own}`) < GROUNDED) {
        skipped.push(`${sp.full_name}: the ${spec.label.toLowerCase()} isn’t based on text you gave, so it wasn’t proposed.`);
        continue;
      }
      before[field] = (sp[field as keyof SpeakerRow] as string | null) ?? '';
      after[field] = v;
    }
    if (Object.keys(after).length) items.push({ id: `s-${sp.id}`, recordId: sp.id, label: sp.full_name ?? 'Speaker', before, after, version: sp.updated_at });
    else if (!skipped.some((x) => x.startsWith(`${sp.full_name}:`))) skipped.push(`${sp.full_name}: nothing to change (no new bio, job title or organisation, or the same as now).`);
  }
  return { items, skipped };
}

/** New FAQs: question and answer required, grounded, not a repeat of an existing question. */
export function buildFaqProposal(existing: { question: string }[], faqs: unknown, source: string): Built {
  const items: ProposalItem[] = [];
  const skipped: string[] = [];
  const have = new Set(existing.map((f) => nameKey(f.question)));
  (Array.isArray(faqs) ? faqs : []).slice(0, MAX_ITEMS).forEach((raw, i) => {
    const f = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const question = clean(f.question, FAQ_FIELDS.question.max);
    const answer = clean(f.answer, FAQ_FIELDS.answer.max);
    const section = clean(f.section, FAQ_FIELDS.section.max) || 'General';
    if (!question || !answer) return;
    if (have.has(nameKey(question))) {
      skipped.push(`“${question}” is already an FAQ.`);
      return;
    }
    if (groundedShare(`${question} ${answer}`, source) < GROUNDED) {
      skipped.push(`“${question}” isn’t based on text you gave, so it wasn’t proposed.`);
      return;
    }
    have.add(nameKey(question));
    items.push({ id: `f-${i}`, recordId: null, label: question, before: {}, after: { section, question, answer }, version: null });
  });
  return { items, skipped };
}

export type EventRow = { id: string; name: string | null; description: string | null; location: string | null; updated_at: string | null };

/** Event details: description and location only (never dates, time zone or visibility). */
export function buildEventDetailsProposal(event: EventRow, changes: unknown, source: string): Built {
  const c = aliased((changes && typeof changes === 'object' ? changes : {}) as Record<string, unknown>, EVENT_ALIASES);
  const before: Record<string, string> = {};
  const after: Record<string, string> = {};
  const skipped: string[] = [];
  for (const [field, spec] of Object.entries(EVENT_FIELDS)) {
    const v = clean(c[field], spec.max);
    if (!v || same(event[field as keyof EventRow] as string | null, v)) continue;
    if (groundedShare(v, `${source}\n${event.name ?? ''}`) < GROUNDED) {
      skipped.push(`The ${spec.label.toLowerCase()} isn’t based on text you gave, so it wasn’t proposed.`);
      continue;
    }
    before[field] = (event[field as keyof EventRow] as string | null) ?? '';
    after[field] = v;
  }
  return {
    items: Object.keys(after).length ? [{ id: `e-${event.id}`, recordId: event.id, label: event.name ?? 'Event', before, after, version: event.updated_at }] : [],
    skipped,
  };
}

/**
 * What to apply: the ticked items, with the organiser's edits (only to fields the proposal
 * changes, within limits). Returns null when nothing valid is left.
 */
export function finalItems(kind: ProposalKind, items: ProposalItem[], selected: unknown, edits: unknown): ProposalItem[] | null {
  const ids = new Set(Array.isArray(selected) ? selected.filter((x): x is string => typeof x === 'string') : items.map((i) => i.id));
  const e = (edits && typeof edits === 'object' ? edits : {}) as Record<string, Record<string, unknown>>;
  const out = items
    .filter((i) => ids.has(i.id))
    .map((i) => {
      const after = { ...i.after };
      for (const [field, v] of Object.entries(e[i.id] ?? {})) {
        const spec = FIELD_LABELS[kind][field];
        if (spec && field in after) after[field] = clean(v, spec.max);
      }
      return { ...i, after };
    })
    .filter((i) => Object.values(i.after).some((v) => v.trim()) && (kind !== 'faqs' || (i.after.question && i.after.answer)));
  return out.length ? out : null;
}

export const undoOpen = (decidedAt: string | null, now = Date.now()) => !!decidedAt && now - Date.parse(decidedAt) < UNDO_HOURS * 3_600_000;

export function proposalSummary(kind: ProposalKind, n: number): string {
  if (kind === 'speakers') return `Update ${n} speaker${n === 1 ? '' : 's'}`;
  if (kind === 'faqs') return `Add ${n} FAQ${n === 1 ? '' : 's'}`;
  return 'Update the event details';
}
