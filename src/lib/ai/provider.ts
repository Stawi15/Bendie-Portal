import 'server-only';
import { aiConfig } from './config';
import { busyWaitSeconds, requestBody, retrySameProvider, shouldFallBack, usableProviders, type CallFailure, type ProviderId } from './chain';

/**
 * Feature 036 — the provider adapter: the only code that calls a model. OpenAI-compatible chat
 * completions with tools; 20 s timeout. Never logs content.
 *
 * Feature 054 — a chain: Groq → Gemini → OpenAI (last resort, only when allowed by its daily
 * allowance). A provider gets one quick retry for a timeout or server error; on a limit (429),
 * other errors or a malformed answer the next provider is tried, and later rounds of the same
 * question stay on it. Keyless providers are skipped. The whole question has 60 s.
 */

import type { ToolDef } from './prompt';
export type { ToolDef };
export type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };
export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };
export type ChatResult = {
  message: { content: string | null; tool_calls?: ToolCall[] };
  usage: { prompt: number; completion: number };
  provider: ProviderId;
  model: string;
};

export class ProviderError extends Error {
  constructor(public kind: 'unavailable' | 'rate_limited' | 'config' | 'bad_response' | 'limit', message: string) {
    super(message);
  }
}

export type Chain = {
  chat: (messages: ChatMessage[], tools: ToolDef[], opts?: { requireTool?: boolean; maxTokens?: number }) => Promise<ChatResult>;
};

const TIMEOUT_MS = 20_000;
/** Whole question, all providers and rounds (doc 34). */
const DEADLINE_MS = 60_000;

export function createChain({ lastResortAllowed, prefer }: { lastResortAllowed: boolean; prefer?: ProviderId[] }): Chain {
  const providers = usableProviders(aiConfig().providers, lastResortAllowed, prefer);
  let current = 0;
  const deadline = Date.now() + DEADLINE_MS;

  async function callOnce(i: number, body: Record<string, unknown>): Promise<ChatResult | CallFailure> {
    const p = providers[i];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(1, Math.min(TIMEOUT_MS, deadline - Date.now())));
    try {
      const res = await fetch(`${p.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${p.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!res.ok) {
        // The provider's error code only (e.g. "tool_use_failed"), never message content.
        const err = (await res.json().catch(() => null)) as { error?: { code?: unknown; type?: unknown } } | { error?: { code?: unknown; status?: unknown } }[] | null;
        const e = Array.isArray(err) ? err[0]?.error : err?.error;
        const code = e && typeof e === 'object' ? String((e as Record<string, unknown>).code ?? (e as Record<string, unknown>).type ?? (e as Record<string, unknown>).status ?? '') : '';
        const ra = Number(res.headers.get('retry-after'));
        return { status: res.status, code: code.replace(/[^a-z0-9_.-]/gi, '').slice(0, 40) || undefined, retryAfter: Number.isFinite(ra) && ra > 0 ? ra : undefined };
      }
      const json = (await res.json().catch(() => null)) as {
        choices?: { message?: ChatResult['message'] }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      } | null;
      const message = json?.choices?.[0]?.message;
      if (!message || (message.content == null && !message.tool_calls?.length)) return { error: 'malformed' };
      return {
        message,
        usage: { prompt: json?.usage?.prompt_tokens ?? 0, completion: json?.usage?.completion_tokens ?? 0 },
        provider: p.id,
        model: p.model,
      };
    } catch (err) {
      return { error: (err as Error).name === 'AbortError' ? 'timeout' : 'network' };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async chat(messages, tools, opts = {}) {
      if (!providers.length) throw new ProviderError('config', 'No provider configured');
      let lastFailure: CallFailure | null = null;
      const failures: CallFailure[] = [];
      let waited = false;
      while (true) {
        for (; current < providers.length; current++) {
          const p = providers[current];
          const body = requestBody(p, messages, tools, !!opts.requireTool, opts.maxTokens);
          for (let attempt = 0; attempt < 2; attempt++) {
            if (Date.now() >= deadline) throw new ProviderError('unavailable', 'Out of time');
            const out = await callOnce(current, body);
            if ('message' in out) return out;
            lastFailure = out;
            failures.push(out);
            console.info(JSON.stringify({ copilotProvider: { provider: p.id, failure: 'status' in out ? out.status : out.error, code: 'code' in out ? out.code : undefined, attempt } }));
            if (attempt === 0 && retrySameProvider(out)) continue;
            break;
          }
          if (lastFailure && !shouldFallBack(lastFailure)) break;
        }
        // 057a review: every provider busy or overloaded → wait as asked (≤ 15 s) and try once more.
        const wait = waited ? null : busyWaitSeconds(failures);
        if (wait === null || Date.now() + wait * 1000 + 5_000 >= deadline) break;
        waited = true;
        console.info(JSON.stringify({ copilotProvider: { allBusy: true, waitSeconds: wait } }));
        await new Promise((r) => setTimeout(r, wait * 1000));
        current = 0;
        failures.length = 0;
      }
      // "Busy" only when every provider said so; otherwise (errors, no credit after a 429 elsewhere) "unavailable".
      const busy = failures.length > 0 && failures.every((f) => 'status' in f && f.status === 429);
      throw new ProviderError(busy ? 'rate_limited' : 'unavailable', 'All providers failed');
    },
  };
}
