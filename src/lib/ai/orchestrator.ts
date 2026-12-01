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
/** Greetings and thanks need no data. */
export const SMALL_TALK = /^\s*(hi|hello|hey|thanks|thank you|thx|ok|okay|great|cool|bye)[\s!.]*$/i;
/** Asking for a draft: the one kind of answer allowed without looking anything up. */
export const DRAFT_REQUEST = /\b(draft|write|compose|reword|rephrase)\b/i;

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
      let res = await chat(messages, round < MAX_ROUNDS ? TOOL_DEFS : []);
      // Grounding (review of the first browser run): an answer about the event must come
      // from a tool in this turn, never from memory of earlier answers. If the model
      // answers without looking anything up, ask again with a tool required. Drafts and
      // small talk are the exceptions.
      if (round === 0 && !res.message.tool_calls?.length) {
        const lastUser = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';
        const isDraft = (res.message.content ?? '').includes('DRAFT:') || DRAFT_REQUEST.test(lastUser);
        if (!isDraft && !SMALL_TALK.test(lastUser)) {
          usage.prompt += res.usage.prompt;
          usage.completion += res.usage.completion;
          res = await chat(messages, TOOL_DEFS, { requireTool: true });
        }
      }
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
