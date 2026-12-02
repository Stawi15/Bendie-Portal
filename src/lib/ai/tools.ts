import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadEventReadinessData } from '../readiness/load';
import { evaluateReadiness } from '../readiness/evaluate';
import type { ReadinessData } from '../readiness/types';
import type { CopilotLink } from './shared';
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

export function createToolRunner(client: SupabaseClient, eventId: string) {
  const ctx: Ctx = { client, eventId };
  const run = async function run(name: string, rawArgs: string): Promise<ToolOutput> {
    let args: Record<string, unknown> = {};
    try {
      args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {};
    } catch {
      return { ok: false, result: { error: 'Arguments were not valid JSON.' }, links: [] };
    }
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
      case 'find_page': {
        const links = findPages(typeof args.query === 'string' ? args.query : '', eventId, 3, { planner: usesPlanner(d) });
        return { ok: true, result: { pages: links.map((l) => l.label.replace(/^Open /, '')) }, links };
      }
      default:
        return { ok: false, result: { error: `Unknown tool ${name}` }, links: [] };
    }
  };
  return { run, planner: async () => usesPlanner(await data(ctx)) };
}
