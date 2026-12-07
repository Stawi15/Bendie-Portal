import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ProviderError, type Chain, type ChatMessage } from './provider';
import type { ProviderId } from './chain';
import { PROPOSAL_TOOL_DEFS, PROPOSAL_TOOL_NAMES, SYSTEM_PROMPT, TOOL_DEFS } from './prompt';
import { createToolRunner } from './tools';
import { splitDraft, trimHistory, type CopilotLink, type CopilotMessage, type CopilotReply } from './shared';
import { findPages } from './format';
import { CHANGE_REQUEST, DRAFT_REQUEST, SMALL_TALK, draftNeedsData } from './shared';

/**
 * Feature 036 — one Copilot turn: system prompt + recent history → the model, which may
 * call read tools (run as the signed-in person) for up to MAX_ROUNDS rounds. Links come
 * only from tool results. Logs tools, latency and tokens — never message text or data.
 *
 * Feature 054: the model is reached through a provider chain (provider.ts); `meta` says which
 * provider/model answered and the tokens used, for the usage record. `meta` is also filled when
 * the turn fails (via the `onMeta` callback in `finally`).
 */
export type AnswerMeta = { provider: ProviderId | null; model: string | null; usage: { prompt: number; completion: number }; ms: number; tools: { name: string; ok: boolean }[] };
const MAX_ROUNDS = 4;
/** Requests to change something (the Copilot is read-only and points to the page instead). */

export async function answer(
  client: SupabaseClient,
  eventId: string,
  history: CopilotMessage[],
  page: string | null,
  chain: Chain,
  onMeta?: (meta: AnswerMeta) => void,
  /** 059: proposals are offered only when the person can edit the event. */
  opts: { organizationId?: string | null; canPropose?: boolean } = {}
): Promise<CopilotReply> {
  const chat = chain.chat;
  // The organiser's own words are the only source proposed text may come from (proposals.ts).
  const source = history.filter((m) => m.role === 'user').map((m) => m.content).join('\n');
  const offered = opts.canPropose ? [...TOOL_DEFS, ...PROPOSAL_TOOL_DEFS] : TOOL_DEFS;
  let provider: ProviderId | null = null;
  let model: string | null = null;
  const started = Date.now();
  const { run, planner, proposals } = createToolRunner(client, eventId, { organizationId: opts.organizationId, source, canPropose: opts.canPropose });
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
      let res = await chat(messages, round < MAX_ROUNDS ? offered : []);
      // Grounding (review of the first browser run): an answer about the event must come
      // from a tool in this turn, never from memory of earlier answers. If the model
      // answers without looking anything up, ask again with a tool required. Small talk and
      // drafts that don't refer to anything in the event are the exceptions.
      if (round === 0 && !res.message.tool_calls?.length) {
        const lastUser = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';
        const isDraft = (res.message.content ?? '').includes('DRAFT:') || DRAFT_REQUEST.test(lastUser);
        const freeDraft = isDraft && !draftNeedsData(lastUser);
        if (!freeDraft && !SMALL_TALK.test(lastUser)) {
          usage.prompt += res.usage.prompt;
          usage.completion += res.usage.completion;
          res = await chat(messages, offered, { requireTool: true });
        }
      }
      usage.prompt += res.usage.prompt;
      usage.completion += res.usage.completion;
      provider = res.provider;
      model = res.model;
      const calls = res.message.tool_calls ?? [];
      if (!calls.length) {
        const text = (res.message.content ?? '').trim() || 'I couldn’t find an answer to that.';
        const { isDraft, text: shown } = splitDraft(text);
        // A change request must always come with the page where the organiser can make it,
        // whether or not the model called find_page (it doesn't every time).
        const lastUser = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';
        const proposed = tools.some((t) => PROPOSAL_TOOL_NAMES.includes(t.name));
        if (!links.length && !proposed && CHANGE_REQUEST.test(lastUser)) links.push(...findPages(lastUser, eventId, 2, { planner: await planner() }));
        return {
          reply: isDraft ? shown : text,
          isDraft,
          tools,
          links: dedupe(links).slice(0, 4),
          ...(proposals.length ? { proposals } : {}),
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
    const ms = Date.now() - started;
    console.info(
      JSON.stringify({ copilot: { eventId, provider, tools: tools.map((t) => `${t.name}:${t.ok ? 'ok' : 'fail'}`), ms, tokens: usage } })
    );
    onMeta?.({ provider, model, usage, ms, tools });
  }
}

const dedupe = (links: CopilotLink[]) => links.filter((l, i) => links.findIndex((x) => x.href === l.href) === i);

export { ProviderError };
