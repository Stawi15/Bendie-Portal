import { NextRequest, NextResponse } from 'next/server';
import { getCallerClient } from '@/lib/readiness/server';
import { applyProposal, loadProposal, rejectProposal, toView, undoProposal } from '@/lib/ai/proposalStore';
import { recordUse } from '@/lib/ai/usage';

/**
 * Feature 059 — act on a Copilot proposal (the person who asked only; RLS).
 * GET → the proposal. POST { action: 'apply', selected?: itemIds, edits?: {itemId: {field: value}} }
 * | { action: 'reject' } | { action: 'undo' }. Apply re-checks every record's version (stale if
 * changed) and saves through the pages' own code with the caller's rights.
 */
const noStore = { headers: { 'Cache-Control': 'no-store' } };
const MESSAGES: Record<string, string> = {
  not_found: 'This proposal wasn’t found.',
  not_pending: 'This proposal has already been decided.',
  nothing_selected: 'Tick at least one change to apply.',
  stale: 'Something changed after this was proposed. Ask Copilot again for a fresh proposal.',
  failed: 'Nothing could be saved: you may not have permission to change these.',
  not_applied: 'Only applied changes can be undone.',
  expired: 'Changes can only be undone within 24 hours.',
};

async function caller() {
  const client = await getCallerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  return user ? client : null;
}

export async function GET(_r: NextRequest, { params }: { params: Promise<{ eventId: string; proposalId: string }> }) {
  const { eventId, proposalId } = await params;
  const client = await caller();
  if (!client) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });
  const p = await loadProposal(client, proposalId, eventId);
  if (!p) return NextResponse.json({ error: 'not_found', message: MESSAGES.not_found }, { status: 404 });
  return NextResponse.json({ proposal: toView(p) }, noStore);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ eventId: string; proposalId: string }> }) {
  const { eventId, proposalId } = await params;
  const client = await caller();
  if (!client) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { action?: unknown; selected?: unknown; edits?: unknown } | null;
  const action = body?.action;
  const started = Date.now();
  try {
    if (action === 'apply') {
      const r = await applyProposal(client, proposalId, eventId, body?.selected, body?.edits);
      if (r.ok || r.view) {
        const p = await loadProposal(client, proposalId, eventId);
        if (p) await recordUse(client, { organization_id: p.organization_id, event_id: eventId, page: `proposal:${p.kind}`, tools: [{ name: 'apply', ok: r.ok }], provider: null, model: null, tokens_in: 0, tokens_out: 0, ms: Date.now() - started, outcome: r.ok ? 'answered' : 'failed' });
      }
      if (r.ok) return NextResponse.json({ proposal: r.view }, noStore);
      return NextResponse.json({ error: r.error, message: r.message ?? MESSAGES[r.error], proposal: r.view }, { status: r.error === 'not_found' ? 404 : 409, ...noStore });
    }
    if (action === 'reject') {
      const v = await rejectProposal(client, proposalId, eventId);
      return v ? NextResponse.json({ proposal: v }, noStore) : NextResponse.json({ error: 'not_found', message: MESSAGES.not_found }, { status: 404 });
    }
    if (action === 'undo') {
      const r = await undoProposal(client, proposalId, eventId);
      if (r.ok) return NextResponse.json({ proposal: r.view, kept: r.kept }, noStore);
      return NextResponse.json({ error: r.error, message: MESSAGES[r.error], proposal: r.view }, { status: r.error === 'not_found' ? 404 : 409, ...noStore });
    }
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  } catch (err) {
    console.error('copilot proposal: failed', action, err instanceof Error ? err.message : '');
    return NextResponse.json({ error: 'failed', message: 'That didn’t work. Try again.' }, { status: 500, ...noStore });
  }
}
