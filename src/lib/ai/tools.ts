import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadEventReadinessData } from '../readiness/load';
import { evaluateReadiness } from '../readiness/evaluate';
import type { ReadinessData } from '../readiness/types';
import type { CopilotLink } from './shared';
import { listFaqs } from '../content/faqs';
import { buildEventDetailsProposal, buildFaqProposal, buildSpeakerProposal, type Built, type ProposalKind, type ProposalView, type SpeakerRow, type EventRow } from './proposals';
import { createProposal, toView } from './proposalStore';
import { catalogFor, type Catalog, type SheetCatalog } from './analysis/catalog';
import { checkPlan, type AnalysisPlan } from './analysis/plan';
import { checkSort } from './sorter/check';
import { destination } from './sorter/destinations';
import type { SortPayload } from './shared';
import {
  DEFAULT_TZ,
  findPages,
  formatAgenda,
  formatConflicts,
  formatReadiness,
  formatSpeakers,
  sectionLink,
  type SpeakerLite,
} from './format';

/**
 * Feature 036 — the Copilot's read tools (doc 27 "Read"). They run as the signed-in
 * person (the caller's client, RLS) and reuse the domain modules; no tool can change
 * data. Each returns compact JSON for the model and the links the drawer may show.
 *
 * Feature 059: three proposal tools (doc 27 "Write") for people who can edit the event. They
 * never change data: they build a proposal from the event's own records (speakers matched by
 * name), the rules in proposals.ts and the organiser's own words (`source`), save it as pending,
 * and the organiser approves it in the drawer.
 */


type Ctx = { client: SupabaseClient; eventId: string; data?: ReadinessData | null; speakers?: SpeakerLite[] | null };

async function data(ctx: Ctx) {
  if (ctx.data === undefined) ctx.data = await loadEventReadinessData(ctx.client, ctx.eventId, undefined);
  return ctx.data;
}

async function speakers(ctx: Ctx): Promise<SpeakerLite[] | null> {
  if (ctx.speakers !== undefined) return ctx.speakers;
  const { data: rows, error } = await ctx.client
    .from('facilitators')
    .select('id,full_name,job_title,organization,bio,avatar_url')
    .eq('event_id', ctx.eventId)
    .order('display_order');
  ctx.speakers = error
    ? null
    : ((rows ?? []) as { id: string; full_name: string | null; job_title: string | null; organization: string | null; bio: string | null; avatar_url: string | null }[]).map((s) => ({
        id: s.id,
        full_name: s.full_name,
        job_title: s.job_title,
        organization: s.organization,
        hasBio: !!s.bio?.trim(),
        hasPhoto: !!s.avatar_url?.trim(),
      }));
  return ctx.speakers;
}

export type ToolOutput = { ok: boolean; result: unknown; links: CopilotLink[] };
const unavailable: ToolOutput = { ok: false, result: { error: 'Not available to you or not loaded.' }, links: [] };

/** Whether the event uses Bendie Planner (Planner pages are only offered then). */
export const usesPlanner = (d: ReadinessData | null | undefined) =>
  !!d?.event.planner_provisioning_status && d.event.planner_provisioning_status !== 'not_required';

/** 067b: `sheets` are the catalogs of sheets attached in this conversation (names and types only). */
/**
 * 067c: `sortSource` is what sort_material's values (and its approval cards) may quote: the
 * organiser's messages plus this turn's shared attachment text (already cleaned). `question` is
 * the organiser's last message (for the intro check).
 */
export type RunnerOptions = { organizationId?: string | null; source?: string; proposalTools?: string[]; sheets?: SheetCatalog[]; sortSource?: string; question?: string };

export function createToolRunner(client: SupabaseClient, eventId: string, opts: RunnerOptions = {}) {
  const ctx: Ctx = { client, eventId };
  const proposals: ProposalView[] = [];
  /** 067b: plans that passed the check this turn (the orchestrator ends the turn on the first). */
  const analyses: { plan: AnalysisPlan; intro: string }[] = [];
  /** 067c: sorts that passed the check this turn (the orchestrator ends the turn on the first). */
  const sorts: SortPayload[] = [];
  let catalogCache: Catalog | null = null;
  /** What plan_analysis may use: this event's lists (Planner ones only when linked) and the conversation's sheets. */
  const catalog = async (): Promise<Catalog> => (catalogCache ??= catalogFor({ planner: usesPlanner(await data(ctx)), sheets: opts.sheets ?? [] }));

  /** Save a proposal (if anything is left after the rules) and tell the model what happened. */
  const propose = async (kind: ProposalKind, built: Built, link: CopilotLink): Promise<ToolOutput> => {
    // Counts only (never names or text): explains a missing card in the logs.
    console.info(JSON.stringify({ copilotProposal: { kind, items: built.items.length, skipped: built.skipped.length, notGrounded: built.skipped.filter((x) => /based on text/.test(x)).length } }));
    if (!built.items.length) return { ok: true, result: { proposed: false, skipped: built.skipped }, links: [] };
    const row = await createProposal(client, { organizationId: opts.organizationId!, eventId, kind, items: built.items });
    if (!row) return { ok: false, result: { error: 'The proposal could not be saved. Try again.' }, links: [] };
    const view = toView(row, built.skipped);
    proposals.push(view);
    return {
      ok: true,
      result: { proposed: true, summary: view.summary, items: built.items.map((i) => i.label), skipped: built.skipped, status: 'Waiting for the organiser to check and approve it. Nothing is saved yet.' },
      links: [link],
    };
  };
  /**
   * 067c: the check, then the approval cards (existing builders, allowed kinds only). Reads only
   * what the builders read (the event, its speakers and FAQs) and saves nothing else: the
   * browser builds the import groups.
   */
  const sortMaterial = async (args: Record<string, unknown>): Promise<ToolOutput> => {
    const d = await data(ctx);
    if (!d) return unavailable;
    const { data: speakerRows, error: speakerError } = await client.from('facilitators').select('id,full_name,job_title,organization,bio,updated_at').eq('event_id', eventId);
    if (speakerError) return unavailable;
    const source = opts.sortSource ?? opts.source ?? '';
    const checked = checkSort(args, {
      catalog: await catalog(),
      planner: usesPlanner(d),
      source,
      question: opts.question ?? '',
      speakers: ((speakerRows ?? []) as SpeakerRow[]).map((r) => r.full_name ?? '').filter(Boolean),
    });
    if (!checked.ok) return { ok: false, result: { error: checked.reason }, links: [] };
    const { proposalItems, ...sort } = checked.sort;
    const proposalIds: SortPayload['proposalIds'] = {};
    const cannot: SortPayload['cannot'] = [];
    const notImported = [...sort.notImported];
    const allowed = new Set(opts.proposalTools ?? []);
    const card = async (kind: ProposalKind, tool: string, build: () => Promise<Built | null>) => {
      if (!allowed.has(tool) || !opts.organizationId) {
        cannot.push(kind === 'speakers' ? 'speakers' : kind);
        return;
      }
      const built = await build();
      if (!built) return;
      const before = proposals.length;
      await propose(kind, built, sectionLink(eventId, kind === 'speakers' ? 'facilitators' : kind === 'faqs' ? 'faqs' : 'basics'));
      if (proposals.length > before) proposalIds[kind] = proposals[proposals.length - 1].id;
      const label = destination(kind)?.label ?? kind;
      for (const why of built.skipped.slice(0, 5)) notImported.push({ what: label, reason: why.slice(0, 120) });
    };
    if (proposalItems.event_details) {
      await card('event_details', 'propose_event_details', async () => {
        const { data: ev, error } = await client.from('events').select('id,name,description,location,updated_at').eq('id', eventId).maybeSingle();
        return error || !ev ? null : buildEventDetailsProposal(ev as EventRow, proposalItems.event_details, source);
      });
    }
    if (proposalItems.speakers?.length) {
      await card('speakers', 'propose_speaker_updates', async () => buildSpeakerProposal((speakerRows ?? []) as SpeakerRow[], proposalItems.speakers, source));
    }
    if (proposalItems.faqs?.length) {
      await card('faqs', 'propose_faqs', async () => {
        const { data: rows, error } = await listFaqs(client, eventId);
        return error ? null : buildFaqProposal((rows ?? []) as { question: string }[], proposalItems.faqs, source);
      });
    }
    sorts.push({ ...sort, notImported, proposalIds, cannot, blankedIds: 0, studioCanEdit: allowed.size > 0 });
    return { ok: true, result: { checked: true }, links: [] };
  };

  const run = async function run(name: string, rawArgs: string): Promise<ToolOutput> {
    let args: Record<string, unknown> = {};
    try {
      args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {};
    } catch {
      return { ok: false, result: { error: 'Arguments were not valid JSON.' }, links: [] };
    }
    if (name === 'plan_analysis') {
      // 067b: the check only; no data is read here (the browser runs the plan).
      const checked = checkPlan(args.plan, await catalog());
      if (!checked.ok) return { ok: false, result: { error: checked.reason }, links: [] };
      const intro = typeof args.intro === 'string' ? args.intro.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
      analyses.push({ plan: checked.plan, intro });
      return { ok: true, result: { checked: true }, links: [] };
    }
    if (name === 'sort_material') return sortMaterial(args);
    const d = await data(ctx);
    if (!d && name !== 'find_page') return unavailable;
    const tz = d?.event.timezone || DEFAULT_TZ;
    switch (name) {
      case 'get_event_summary': {
        const e = d!.event;
        return {
          ok: true,
          result: {
            name: e.name,
            status: e.status,
            starts: e.starts_at,
            ends: e.ends_at,
            timeZone: tz,
            location: e.location,
            sessions: d!.sessions?.length ?? null,
            speakers: d!.counts.facilitators ?? null,
            appMembers: d!.members?.filter((m) => m.role !== 'admin').length ?? null,
          },
          links: [],
        };
      }
      case 'get_event_readiness': {
        const r = formatReadiness(evaluateReadiness(d!), eventId);
        return { ok: true, result: { ...r, links: undefined }, links: r.links };
      }
      case 'list_speakers': {
        const sp = await speakers(ctx);
        if (!sp || !d!.sessions) return unavailable;
        return { ok: true, result: formatSpeakers(sp, d!.sessions), links: [sectionLink(eventId, 'facilitators')] };
      }
      case 'get_agenda': {
        const sp = (await speakers(ctx)) ?? [];
        if (!d!.sessions) return unavailable;
        const day = typeof args.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.day) ? args.day : undefined;
        return { ok: true, result: formatAgenda(d!.sessions, sp, tz, day), links: [sectionLink(eventId, 'agenda')] };
      }
      case 'check_schedule_conflicts': {
        const sp = (await speakers(ctx)) ?? [];
        if (!d!.sessions) return unavailable;
        return { ok: true, result: formatConflicts(d!.sessions, sp, d!.event, tz), links: [sectionLink(eventId, 'agenda')] };
      }
      case 'propose_speaker_updates':
      case 'propose_faqs':
      case 'propose_event_details': {
        if (!opts.proposalTools?.includes(name) || !opts.organizationId) return { ok: false, result: { error: 'You don’t have permission to change these for this event.' }, links: [] };
        const source = opts.source ?? '';
        if (name === 'propose_speaker_updates') {
          const { data: rows, error } = await client.from('facilitators').select('id,full_name,job_title,organization,bio,updated_at').eq('event_id', eventId);
          if (error) return unavailable;
          // Field names only (never values), to see how models phrase the call.
          console.info(JSON.stringify({ copilotProposalArgs: { kind: 'speakers', keys: Object.keys(args), itemKeys: Array.isArray(args.updates) ? [...new Set((args.updates as Record<string, unknown>[]).flatMap((u) => (u && typeof u === 'object' ? Object.keys(u) : [])))] : typeof args.updates } }));
          return propose('speakers', buildSpeakerProposal((rows ?? []) as SpeakerRow[], args.updates, source), sectionLink(eventId, 'facilitators'));
        }
        if (name === 'propose_faqs') {
          const { data: rows, error } = await listFaqs(client, eventId);
          if (error) return unavailable;
          return propose('faqs', buildFaqProposal((rows ?? []) as { question: string }[], args.faqs, source), sectionLink(eventId, 'faqs'));
        }
        const { data: ev, error } = await client.from('events').select('id,name,description,location,updated_at').eq('id', eventId).maybeSingle();
        if (error || !ev) return unavailable;
        return propose('event_details', buildEventDetailsProposal(ev as EventRow, args, source), sectionLink(eventId, 'basics'));
      }
      case 'find_page': {
        const links = findPages(typeof args.query === 'string' ? args.query : '', eventId, 3, { planner: usesPlanner(d) });
        return { ok: true, result: { pages: links.map((l) => l.label.replace(/^Open /, '')) }, links };
      }
      default:
        return { ok: false, result: { error: `Unknown tool ${name}` }, links: [] };
    }
  };
  return { run, planner: async () => usesPlanner(await data(ctx)), proposals, analyses, sorts, catalog };
}
