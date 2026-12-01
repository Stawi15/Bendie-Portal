import 'server-only';
import { aiConfig } from './config';

/**
 * Feature 036 — the provider adapter: the only code that knows how to call the model.
 * OpenAI-compatible chat completions with tools; 20 s timeout; one retry on a timeout or
 * 5xx, and on a 429 after the provider's retry-after (max 10 s). Returns the assistant message and token usage. Never logs content.
 */

import type { ToolDef } from './prompt';
export type { ToolDef };
export type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };
export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };
export type ChatResult = { message: { content: string | null; tool_calls?: ToolCall[] }; usage: { prompt: number; completion: number } };

export class ProviderError extends Error {
  constructor(public kind: 'unavailable' | 'rate_limited' | 'config' | 'bad_response', message: string) {
    super(message);
  }
}

async function once(body: unknown, signal: AbortSignal): Promise<Response> {
  const c = aiConfig();
  return fetch(`${c.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${c.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
    cache: 'no-store',
  });
}

export async function chat(
  messages: ChatMessage[],
  tools: ToolDef[],
  opts: { model?: 'standard' | 'fast'; requireTool?: boolean } = {}
): Promise<ChatResult> {
  const c = aiConfig();
  if (!c.apiKey) throw new ProviderError('config', 'No model key configured');
  const body = {
    model: opts.model === 'fast' ? c.modelFast : c.modelStandard,
    messages,
    tools: tools.length ? tools : undefined,
    tool_choice: tools.length ? (opts.requireTool ? 'required' : 'auto') : undefined,
    temperature: 0.2,
    max_tokens: 900,
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await once(body, controller.signal);
      if (res.status === 429) {
        // Free-tier limits are per minute: wait as long as the provider asks (max 10 s), once.
        if (attempt === 0) {
          const wait = Math.min(10, Number(res.headers.get('retry-after')) || 3);
          console.info(JSON.stringify({ copilotProvider: { rateLimited: true, waitSeconds: wait } }));
          await new Promise((r) => setTimeout(r, wait * 1000));
          continue;
        }
        throw new ProviderError('rate_limited', 'Provider status 429');
      }
      if (res.status >= 500) {
        if (attempt === 0) continue;
        throw new ProviderError('unavailable', `Provider status ${res.status}`);
      }
      if (!res.ok) throw new ProviderError('bad_response', `Provider status ${res.status}`);
      const json = (await res.json()) as {
        choices?: { message?: ChatResult['message'] }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const message = json.choices?.[0]?.message;
      if (!message) throw new ProviderError('bad_response', 'No message');
      return { message, usage: { prompt: json.usage?.prompt_tokens ?? 0, completion: json.usage?.completion_tokens ?? 0 } };
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      if (attempt === 0) continue; // timeout or network: one retry
      throw new ProviderError('unavailable', (err as Error).name === 'AbortError' ? 'Timed out' : 'Network error');
    } finally {
      clearTimeout(timer);
    }
  }
  throw new ProviderError('unavailable', 'Unavailable');
}
