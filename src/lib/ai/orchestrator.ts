import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ProviderError, type Chain, type ChatMessage } from './provider';
import type { ProviderId } from './chain';
import { ANALYSIS_TOOL_DEF, ATTACHMENT_TURN_LINE, PROPOSAL_TOOL_DEFS, PROPOSAL_TOOL_NAMES, SORT_TOOL_DEF, SYSTEM_PROMPT, TOOL_DEFS } from './prompt';
import { catalogPrompt, type SheetCatalog } from './analysis/catalog';
import { checkPlan, safeIntro, usageName, withoutWrittenPlan, writtenPlan } from './analysis/plan';
import { createToolRunner } from './tools';
import { SORT_REQUEST, sortUsageName, withoutSortLine, writtenSort } from './sorter/check';
import { guardReply } from './replyGuard';
import { destinationPrompt, destinationsFor } from './sorter/destinations';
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
export type AnswerMeta = { provider: ProviderId | null; model: string | null; usage: { prompt: number; completion: number }; ms: number; tools: { name: string; ok: boolean }[]; replyRemoved?: number };
const MAX_ROUNDS = 4;
/** 059: the proposal tools in the organiser's words, for the per-conversation line above. */
const PROPOSAL_WORDS: [string, string][] = [
  ['propose_speaker_updates', "speakers' bio, job title or organisation (propose_speaker_updates)"],
  ['propose_faqs', 'new FAQs (propose_faqs)'],
  ['propose_event_details', "the event's description or location (propose_event_details)"],
];
/** Requests to change something (the Copilot is read-only and points to the page instead). */

async function answerTurn(
  client: SupabaseClient,
  eventId: string,
  history: CopilotMessage[],
  page: string | null,
  chain: Chain,
  onMeta?: (meta: AnswerMeta) => void,
  /** 059: the proposal tools this person may use (only kinds they can actually save). */
  opts: { organizationId?: string | null; proposalTools?: string[]; attachments?: string; sheets?: SheetCatalog[]; blankedIds?: number } = {}
): Promise<CopilotReply> {
  const chat = chain.chat;
  // The organiser's own words are the only source proposed text may come from (proposals.ts).
  const source = history.filter((m) => m.role === 'user').map((m) => m.content).join('\n');
  const lastQuestion = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';
  // 067c: sort_material may also quote this turn's shared attachment text (research R4).
  const sortSource = opts.attachments ? `${source}\n${opts.attachments}` : source;
  // 070 (FR-007): a message with attachments gets no proposal tools; attachment content reaches
  // approval cards only through sort_material, which checks it.
  const hasAttachments = !!opts.attachments;
  const allowed = new Set(hasAttachments ? [] : (opts.proposalTools ?? []));
  const offered = [...TOOL_DEFS, ANALYSIS_TOOL_DEF, SORT_TOOL_DEF, ...PROPOSAL_TOOL_DEFS.filter((t) => allowed.has(t.function.name))];
  let provider: ProviderId | null = null;
  let model: string | null = null;
  const started = Date.now();
  const { run, planner, proposals, analyses, sorts, catalog } = createToolRunner(client, eventId, {
    organizationId: opts.organizationId,
    source,
    proposalTools: [...allowed],
    sheets: opts.sheets,
    sortSource,
    question: lastQuestion,
  });
  // 067b: what plan_analysis may use (names and types only), appended to the instructions.
  const offeredCatalog = await catalog();
  const sources = catalogPrompt(offeredCatalog);
  // 067c: where sort_material may place things (names and labels only).
  const usesPlannerLists = await planner();
  const destinations = destinationPrompt(destinationsFor({ planner: usesPlannerLists }), { planner: usesPlannerLists });
  // 067b: the plans behind earlier answers come back as "[analysis plan: …]" lines. Kept in the
  // assistant's own turns, the model copies them as text instead of calling the tool, so they move
  // into the instructions and the turns keep only the words that were shown.
  const earlier: string[] = [];
  const shownHistory = trimHistory(history).map((m) => {
    if (m.role !== 'assistant') return m;
    // 067c: the "[sorted: …]" line only marks a sort answer for the browser; the model never sees it.
    if (m.content.includes('[sorted:')) return { ...m, content: withoutSortLine(m.content) || 'Here’s where this goes.' };
    const w = writtenPlan(m.content);
    if (!w) return m;
    // They come from the browser, so only a plan that passes the check (known columns, cleaned
    // values) reaches the instructions.
    const checked = checkPlan(w.plan, offeredCatalog);
    if (checked.ok) earlier.push(JSON.stringify(checked.plan));
    return { ...m, content: withoutWrittenPlan(m.content) || 'Here’s the answer.' };
  });
  const earlierPlans = earlier.length
    ? `\nPlans behind earlier analysis answers in this conversation (most recent last). To refine one, call plan_analysis with a changed copy: ${earlier.slice(-3).join(' | ')}`
    : '';
  const messages: ChatMessage[] = [
    {
      role: 'system',
      content:
        SYSTEM_PROMPT +
        (page ? `\nThe organiser is on the "${page.replace(/[^a-z0-9-]/gi, '')}" page.` : '') +
        // 059: say plainly which changes this organiser can propose (models otherwise guess).
        `\n${sources}` +
        earlierPlans +
        `\n${destinations}` +
        `\n${hasAttachments ? ATTACHMENT_TURN_LINE : allowed.size ? `For this organiser you can propose: ${PROPOSAL_WORDS.filter(([t]) => allowed.has(t)).map(([, w]) => w).join('; ')}. When they ask for one of these and give the text, call the matching propose tool.` : 'This organiser can’t change anything through you: for any change, call find_page and point them to the page.'}`,
    },
    ...shownHistory.map((m) => ({ role: m.role, content: m.content }) as ChatMessage),
  ];
  // 067a: attachments ride on this turn's question only, fenced as untrusted data. They are not
  // part of `source`, so proposals can still only quote the organiser's own words.
  if (opts.attachments) {
    const last = messages[messages.length - 1];
    if (last?.role === 'user') last.content = `${last.content}\n\n${opts.attachments}`;
  }
  const tools: CopilotReply['tools'] = [];
  /** 067c: a checked sort ends the turn; the browser builds the card. */
  const sortReply = (): CopilotReply => {
    const sort = { ...sorts[sorts.length - 1], blankedIds: Math.max(0, Math.min(999, opts.blankedIds ?? 0)) };
    tools.push({ name: sortUsageName(sort), ok: true });
    return { reply: sort.intro || 'Here’s where this goes.', isDraft: false, tools, links: [], sort, ...(proposals.length ? { proposals } : {}) };
  };
  const links: CopilotLink[] = [];
  const skippedNotes: string[] = [];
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
        // 067a: a question about an attached file can be answered from the attachment itself.
        if (!freeDraft && !SMALL_TALK.test(lastUser) && !opts.attachments) {
          usage.prompt += res.usage.prompt;
          usage.completion += res.usage.completion;
          res = await chat(messages, offered, { requireTool: true });
        }
        // 067c: "Where does this go?" with material shared must be sorted, not just described
        // (the 067a exception above lets the model answer from the attachment instead).
        else if (SORT_REQUEST.test(lastUser) && (opts.attachments || opts.sheets?.length) && !res.message.tool_calls?.length && !writtenSort(res.message.content ?? '')) {
          usage.prompt += res.usage.prompt;
          usage.completion += res.usage.completion;
          res = await chat(messages, [SORT_TOOL_DEF], { requireTool: true });
        }
      }
      usage.prompt += res.usage.prompt;
      usage.completion += res.usage.completion;
      provider = res.provider;
      model = res.model;
      const calls = res.message.tool_calls ?? [];
      if (!calls.length) {
        // 067b: the model sometimes writes the plan as text, copying the "[analysis plan: …]" lines
        // of earlier answers. Treat it exactly like a plan_analysis call: same check, same path.
        // 067c: a sort written out as text goes through the same check as a sort_material call.
        const writtenS = writtenSort(res.message.content ?? '');
        if (writtenS) {
          const out = await run('sort_material', JSON.stringify({ ...writtenS.args, intro: typeof writtenS.args.intro === 'string' ? writtenS.args.intro : writtenS.intro }));
          if (out.ok && sorts.length) return sortReply();
          tools.push({ name: 'sort_material', ok: false });
          messages.push({ role: 'assistant', content: writtenS.intro || null });
          messages.push({ role: 'user', content: `(That sort can't be used: ${JSON.stringify(out.result)}. Call sort_material with corrected arguments, or say plainly what can't be placed.)` });
          continue;
        }
        const written = writtenPlan(res.message.content ?? '');
        if (written) {
          const out = await run('plan_analysis', JSON.stringify({ intro: written.intro || 'Here’s the answer.', plan: written.plan }));
          if (out.ok && analyses.length) {
            const a = analyses[analyses.length - 1];
            tools.push({ name: usageName(a.plan), ok: true });
            const lastUser = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';
            const intro = safeIntro(a.intro, lastUser);
            return { reply: intro, isDraft: false, tools, links: [], analysis: { plan: a.plan, intro } };
          }
          tools.push({ name: 'plan_analysis', ok: false });
          // A plan that fails the check goes back to the model, as a failed tool call would.
          messages.push({ role: 'assistant', content: withoutWrittenPlan(res.message.content ?? '') || null });
          messages.push({ role: 'user', content: `(That plan can't run: ${JSON.stringify(out.result)}. Call plan_analysis with a corrected plan, or say plainly why it can't be answered.)` });
          continue;
        }
        const text = withoutWrittenPlan((res.message.content ?? '').trim()) || 'I couldn’t find an answer to that.';
        const { isDraft, text: shown } = splitDraft(text);
        // A change request must always come with the page where the organiser can make it,
        // whether or not the model called find_page (it doesn't every time).
        const lastUser = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';
        const proposed = tools.some((t) => PROPOSAL_TOOL_NAMES.includes(t.name));
        // 059: if a proposal tool ran but nothing was proposed, say so (and why) in the app's own
        // words, so a reply can never point to a card that doesn't exist.
        const nothingProposed = proposed && proposals.length === 0;
        if (!links.length && !proposed && CHANGE_REQUEST.test(lastUser)) links.push(...findPages(lastUser, eventId, 2, { planner: await planner() }));
        const notice = nothingProposed
          ? `\n\nNothing was proposed${skippedNotes.length ? `: ${skippedNotes.join(' ')}` : '.'} You can paste the text you want and ask again, or make the change on the page.`
          : '';
        return {
          reply: (isDraft ? shown : nothingProposed ? text.replace(/[^.!?]*\b(card|approve)\b[^.!?]*[.!?]/gi, '').trim() : text) + notice,
          isDraft,
          tools,
          links: dedupe(links).slice(0, 4),
          ...(proposals.length ? { proposals } : {}),
        };
      }
      messages.push({ role: 'assistant', content: res.message.content ?? null, tool_calls: calls });
      for (const call of calls) {
        const out = await run(call.function.name, call.function.arguments);
        // 067b: a checked plan ends the turn. The browser runs it and writes the figures, so the
        // model never gets a chance to state (or invent) one.
        if (call.function.name === 'plan_analysis' && out.ok && analyses.length) {
          const a = analyses[analyses.length - 1];
          tools.push({ name: usageName(a.plan), ok: true });
          const lastUser = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';
          const intro = safeIntro(a.intro, lastUser);
          return { reply: intro, isDraft: false, tools, links: [], analysis: { plan: a.plan, intro } };
        }
        if (call.function.name === 'sort_material' && out.ok && sorts.length) return sortReply();
        if (PROPOSAL_TOOL_NAMES.includes(call.function.name)) {
          const r = out.result as { skipped?: unknown };
          if (Array.isArray(r?.skipped)) skippedNotes.push(...r.skipped.filter((x): x is string => typeof x === 'string'));
        }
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

/**
 * Feature 070 — the Copilot's answer to one question. On a turn with attachments, every text the
 * organiser will read (the reply, and an analysis or sort intro) goes through the reply check
 * (replyGuard.ts), whichever provider answered; the count is reported as `replyRemoved`.
 */
export async function answer(...args: Parameters<typeof answerTurn>): Promise<CopilotReply> {
  const [client, eventId, history, page, chain, onMeta, opts = {}] = args;
  if (!opts.attachments) return answerTurn(...args);
  const ctx = { attachmentText: opts.attachments, ownWords: history.filter((m) => m.role === 'user').map((m) => m.content).join('\n') };
  let meta: AnswerMeta | null = null;
  let removed = 0;
  // The reply is often the same text as the analysis or sort intro: check each text once.
  const seen = new Map<string, string>();
  const check = (text: string) => {
    const done = seen.get(text);
    if (done !== undefined) return done;
    const r = guardReply(text, ctx);
    removed += r.removed;
    seen.set(text, r.reply);
    return r.reply;
  };
  try {
    const out = await answerTurn(client, eventId, history, page, chain, (m) => (meta = m), opts);
    return {
      ...out,
      reply: check(out.reply),
      ...(out.analysis ? { analysis: { ...out.analysis, intro: check(out.analysis.intro) } } : {}),
      ...(out.sort ? { sort: { ...out.sort, intro: out.sort.intro ? check(out.sort.intro) : out.sort.intro } } : {}),
    };
  } finally {
    if (meta) onMeta?.({ ...(meta as AnswerMeta), replyRemoved: removed });
  }
}
