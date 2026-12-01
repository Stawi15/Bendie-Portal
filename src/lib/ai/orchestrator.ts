import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { chat, ProviderError, type ChatMessage } from './provider';
import { SYSTEM_PROMPT, TOOL_DEFS } from './prompt';
import { createToolRunner } from './tools';
import { splitDraft, trimHistory, type CopilotLink, type CopilotMessage, type CopilotReply } from './shared';
import { findPages } from './format';

/**
 * Feature 036 — one Copilot turn: system prompt + recent history → the model, which may
 * call read tools (run as the signed-in person) for up to MAX_ROUNDS rounds. Links come
 * only from tool results. Logs tools, latency and tokens — never message text or data.
 */
const MAX_ROUNDS = 4;
/** Requests to change something (the Copilot is read-only and points to the page instead). */
export const CHANGE_REQUEST = /\b(add|create|delete|remove|change|edit|update|rename|send|publish|cancel|move|upload|import|invite)\b/i;

export async function answer(
  client: SupabaseClient,
  eventId: string,
  history: CopilotMessage[],
  page: string | null
): Promise<CopilotReply> {
  const started = Date.now();
  const run = createToolRunner(client, eventId);
  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT + (page ? `\nThe organiser is on the "${page.replace(/[^a-z0-9-]/gi, '')}" page.` : '') },
    ...trimHistory(history).map((m) => ({ role: m.role, content: m.content }) as ChatMessage),
  ];
  const tools: CopilotReply['tools'] = [];
  const links: CopilotLink[] = [];
  const usage = { prompt: 0, completion: 0 };

  try {
    for (let round = 0; round <= MAX_ROUNDS; round++) {
      // On the last round, no tools: the model must answer with what it has.
      const res = await chat(messages, round < MAX_ROUNDS ? TOOL_DEFS : []);
      usage.prompt += res.usage.prompt;
      usage.completion += res.usage.completion;
      const calls = res.message.tool_calls ?? [];
      if (!calls.length) {
        const text = (res.message.content ?? '').trim() || 'I couldn’t find an answer to that.';
        const { isDraft, text: shown } = splitDraft(text);
        // A change request must always come with the page where the organiser can make it,
        // whether or not the model called find_page (it doesn't every time).
        const lastUser = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';
        if (!links.length && CHANGE_REQUEST.test(lastUser)) links.push(...findPages(lastUser, eventId, 2));
        return {
          reply: isDraft ? shown : text,
          isDraft,
          tools,
          links: dedupe(links).slice(0, 4),
        };
      }
      messages.push({ role: 'assistant', content: res.message.content ?? null, tool_calls: calls });
      for (const call of calls) {
        const out = await run(call.function.name, call.function.arguments);
        tools.push({ name: call.function.name, ok: out.ok });
        links.push(...out.links);
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(out.result) });
      }
    }
    return { reply: 'I couldn’t finish that. Try asking in a simpler way.', isDraft: false, tools, links: [] };
  } finally {
    console.info(
      JSON.stringify({ copilot: { eventId, tools: tools.map((t) => `${t.name}:${t.ok ? 'ok' : 'fail'}`), ms: Date.now() - started, tokens: usage } })
    );
  }
}

const dedupe = (links: CopilotLink[]) => links.filter((l, i) => links.findIndex((x) => x.href === l.href) === i);

export { ProviderError };
