import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { normaliseSpeakerInput, speakerToInput, type Speaker } from '../speakers';
import { createFaq, deleteFaq } from '../content/faqs';
import { finalItems, proposalSummary, undoOpen, type ProposalItem, type ProposalKind, type ProposalView } from './proposals';
export type { ProposalView };

/**
 * Feature 059 — saving, applying and undoing Copilot proposals, always with the caller's own
 * client (RLS: their own proposals; the records' own policies decide every save, so the content
 * audit records the person). Saves go through the same code the pages use (speakers'
 * normaliseSpeakerInput, the FAQs module, the event details update).
 */
type Row = {
  id: string;
  organization_id: string;
  event_id: string;
  kind: ProposalKind;
  summary: string;
  items: ProposalItem[];
  status: ProposalView['status'];
  applied: { items: ProposalItem[]; created?: Record<string, string>; failed?: string[] } | null;
  decided_at: string | null;
};

export const toView = (r: Row, skipped?: string[]): ProposalView => ({
  id: r.id,
  kind: r.kind,
  summary: r.summary,
  status: r.status,
  items: r.status === 'applied' || r.status === 'undone' ? (r.applied?.items ?? r.items) : r.items,
  skipped,
  decidedAt: r.decided_at,
  canUndo: r.status === 'applied' && undoOpen(r.decided_at),
});

export async function createProposal(
  client: SupabaseClient,
  p: { organizationId: string; eventId: string; kind: ProposalKind; items: ProposalItem[] }
): Promise<Row | null> {
  const { data, error } = await client
    .from('ai_proposals')
    .insert({ organization_id: p.organizationId, event_id: p.eventId, kind: p.kind, summary: proposalSummary(p.kind, p.items.length), items: p.items })
    .select('id,organization_id,event_id,kind,summary,items,status,applied,decided_at')
    .single();
  if (error) {
    console.error('copilot: proposal not saved', error.code ?? '');
    return null;
  }
  return data as Row;
}

export async function loadProposal(client: SupabaseClient, id: string, eventId: string): Promise<Row | null> {
  const { data } = await client.from('ai_proposals').select('id,organization_id,event_id,kind,summary,items,status,applied,decided_at').eq('id', id).eq('event_id', eventId).maybeSingle();
  return (data as Row | null) ?? null;
}

async function setStatus(client: SupabaseClient, id: string, patch: Partial<Pick<Row, 'status' | 'applied' | 'decided_at'>> & { undone_at?: string }) {
  const { data, error } = await client.from('ai_proposals').update(patch).eq('id', id).select('id,organization_id,event_id,kind,summary,items,status,applied,decided_at').single();
  if (error) throw new Error('status_not_saved');
  return data as Row;
}

/** Current version (updated_at) and values of the records a proposal touches. */
async function current(client: SupabaseClient, kind: ProposalKind, eventId: string, ids: string[]) {
  if (kind === 'speakers') {
    const { data } = await client.from('facilitators').select('*').eq('event_id', eventId).in('id', ids);
    return new Map(((data ?? []) as (Speaker & { updated_at: string | null })[]).map((r) => [r.id, r]));
  }
  if (kind === 'event_details') {
    const { data } = await client.from('events').select('id,description,location,updated_at').eq('id', eventId);
    return new Map(((data ?? []) as { id: string; updated_at: string | null }[]).map((r) => [r.id, r]));
  }
  return new Map<string, { updated_at: string | null }>();
}

export type ApplyResult = { ok: true; view: ProposalView } | { ok: false; error: 'not_found' | 'not_pending' | 'nothing_selected' | 'stale' | 'failed'; view?: ProposalView; message?: string };

export async function applyProposal(client: SupabaseClient, id: string, eventId: string, selected: unknown, edits: unknown): Promise<ApplyResult> {
  const p = await loadProposal(client, id, eventId);
  if (!p) return { ok: false, error: 'not_found' };
  if (p.status !== 'pending') return { ok: false, error: 'not_pending', view: toView(p) };
  const items = finalItems(p.kind, p.items, selected, edits);
  if (!items) return { ok: false, error: 'nothing_selected' };

  // Re-check: every record still exactly as it was when proposed (doc 27: otherwise stale).
  const recordIds = items.map((i) => i.recordId).filter((x): x is string => !!x);
  const now = await current(client, p.kind, eventId, recordIds);
  for (const i of items) {
    if (!i.recordId) continue;
    const r = now.get(i.recordId);
    if (!r || (r.updated_at ?? null) !== (i.version ?? null)) {
      const v = await setStatus(client, id, { status: 'stale', decided_at: new Date().toISOString() });
      return { ok: false, error: 'stale', view: toView(v), message: `${i.label} changed after this was proposed. Ask again for a fresh proposal.` };
    }
  }

  const done: ProposalItem[] = [];
  const created: Record<string, string> = {};
  const failed: string[] = [];
  for (const [n, i] of items.entries()) {
    try {
      if (p.kind === 'speakers') {
        const row = now.get(i.recordId!) as unknown as Speaker;
        const input = { ...speakerToInput(row), ...i.after };
        const { data, error } = await client.from('facilitators').update(normaliseSpeakerInput(input)).eq('id', i.recordId!).eq('event_id', eventId).select('id');
        if (error || !data?.length) throw new Error('refused');
      } else if (p.kind === 'event_details') {
        const { data, error } = await client.from('events').update(i.after).eq('id', eventId).select('id');
        if (error || !data?.length) throw new Error('refused');
      } else {
        const { count } = await client.from('faqs').select('id', { count: 'exact', head: true }).eq('event_id', eventId);
        const { data, error } = await createFaq(client, eventId, { section: i.after.section || 'General', question: i.after.question, answer: i.after.answer }, (count ?? 0) + n);
        if (error || !data) throw new Error('refused');
        created[i.id] = (data as { id: string }).id;
      }
      done.push(i);
    } catch {
      failed.push(i.label);
    }
  }
  const v = await setStatus(client, id, {
    status: done.length ? 'applied' : 'failed',
    decided_at: new Date().toISOString(),
    applied: { items: done, created, failed },
  });
  return done.length ? { ok: true, view: toView(v) } : { ok: false, error: 'failed', view: toView(v), message: 'Nothing could be saved: you may not have permission to change these.' };
}

export async function rejectProposal(client: SupabaseClient, id: string, eventId: string): Promise<ProposalView | null> {
  const p = await loadProposal(client, id, eventId);
  if (!p || p.status !== 'pending') return p ? toView(p) : null;
  return toView(await setStatus(client, id, { status: 'rejected', decided_at: new Date().toISOString() }));
}

export type UndoResult = { ok: true; view: ProposalView; kept: string[] } | { ok: false; error: 'not_found' | 'not_applied' | 'expired'; view?: ProposalView };

/**
 * Put the old values back (24 h). A record changed since the proposal was applied is left as it
 * is and named (never overwritten); a created FAQ is removed only if it's unchanged.
 */
export async function undoProposal(client: SupabaseClient, id: string, eventId: string): Promise<UndoResult> {
  const p = await loadProposal(client, id, eventId);
  if (!p) return { ok: false, error: 'not_found' };
  if (p.status !== 'applied' || !p.applied) return { ok: false, error: 'not_applied', view: toView(p) };
  if (!undoOpen(p.decided_at)) return { ok: false, error: 'expired', view: toView(p) };
  const kept: string[] = [];
  const items = p.applied.items;
  if (p.kind === 'faqs') {
    for (const i of items) {
      const faqId = p.applied.created?.[i.id];
      if (!faqId) continue;
      const { data } = await client.from('faqs').select('question,answer').eq('id', faqId).maybeSingle();
      const f = data as { question: string; answer: string } | null;
      if (!f) continue;
      if (f.question.trim() !== i.after.question.trim() || f.answer.trim() !== i.after.answer.trim()) {
        kept.push(i.label);
        continue;
      }
      const { error } = await deleteFaq(client, faqId);
      if (error) kept.push(i.label);
    }
  } else {
    const now = await current(client, p.kind, eventId, items.map((i) => i.recordId!).filter(Boolean));
    for (const i of items) {
      const r = now.get(i.recordId!) as Record<string, unknown> | undefined;
      const unchanged = !!r && Object.entries(i.after).every(([k, v]) => String(r[k] ?? '').trim() === v.trim());
      if (!unchanged) {
        kept.push(i.label);
        continue;
      }
      const res =
        p.kind === 'speakers'
          ? await client.from('facilitators').update(normaliseSpeakerInput({ ...speakerToInput(r as unknown as Speaker), ...i.before })).eq('id', i.recordId!).select('id')
          : await client.from('events').update(Object.fromEntries(Object.entries(i.before).map(([k, v]) => [k, v || null]))).eq('id', eventId).select('id');
      if (res.error || !res.data?.length) kept.push(i.label);
    }
  }
  const v = await setStatus(client, id, { status: 'undone', undone_at: new Date().toISOString() });
  return { ok: true, view: toView(v), kept };
}
