import { NextRequest, NextResponse } from 'next/server';
import { eventGate, fail, noStore, userLimitGate } from '@/lib/ai/orgGate';
import { aiConfig } from '@/lib/ai/config';
import { checkDocumentFile } from '@/lib/ai/documentImport';
import { readAttachment, readPasted, DocumentTextError, type DocumentTextReason } from '@/lib/ai/documentText';

/**
 * Feature 067a — reads one Copilot attachment (PDF, DOCX, TXT or pasted text) into cleaned text.
 * POST multipart `file`, or JSON { text } → { name, kind, pages?, text, truncated, findings }.
 * Read-only: never calls the AI, stores nothing, no-store. Same gate as the Copilot (signed in,
 * event visible, organisation's Copilot on). Not counted towards the person's limits, but refused
 * when they're already over them. Spreadsheets never come here: they're summarised in the browser.
 */
export const maxDuration = 30;

const MAX_PASTE_CHARS = 200_000;
const STATUS: Record<DocumentTextReason, number> = {
  bad_file: 400,
  no_text: 400,
  password_protected: 400,
  too_many_pages: 413,
  unpacked_too_large: 413,
  too_slow: 408,
};

export async function POST(request: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventGate(eventId);
  if ('error' in ctx) return ctx.error;
  if (!ctx.enabled || !ctx.organizationId) return fail('copilot_off', 403);
  const personal = await userLimitGate(ctx.client, ctx.userId);
  if (personal) return personal;

  const maxChars = aiConfig().attachmentChars;
  try {
    if ((request.headers.get('content-type') ?? '').includes('application/json')) {
      const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
      if (typeof body?.text !== 'string' || !body.text.trim()) return fail('bad_request', 400);
      if (body.text.length > MAX_PASTE_CHARS) return fail('too_large', 413);
      return NextResponse.json({ name: 'Pasted text', kind: 'paste', ...readPasted(body.text, maxChars) }, noStore);
    }

    const form = await request.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File)) return fail('bad_request', 400);
    const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
    const check = checkDocumentFile(file.name, file.size, head);
    if (!check.ok) return fail(check.reason, check.reason === 'too_large' ? 413 : 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const read = await readAttachment(check.kind, bytes, maxChars);
    return NextResponse.json({ name: file.name.slice(0, 120), kind: check.kind, ...read }, noStore);
  } catch (err) {
    if (err instanceof DocumentTextError) return fail(err.reason, STATUS[err.reason]);
    console.error('copilot attachments: read failed');
    return fail('bad_file', 400);
  }
}
