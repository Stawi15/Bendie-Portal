/**
 * Feature 054 — pure parts of the Copilot provider chain (no network, no settings), so they can
 * be unit tested. The chain itself is in provider.ts; the order and models come from config.ts.
 */
import type { AiUserUsageResult } from '@/types/database';

export type ProviderId = 'groq' | 'gemini' | 'openai';

export type ProviderSettings = {
  id: ProviderId;
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Used only when every earlier provider failed in this question, within a daily allowance. */
  lastResort?: boolean;
};

/**
 * Providers in their fixed order from settings (names only here; keys stay server-side).
 * Shared by config.ts (process.env) and the evaluation (.env.test.local).
 *
 * Feature 058: free plans limit each model (and each account or project) separately, so every
 * provider can list backup models (`GROQ_FALLBACK_MODELS`, `GEMINI_FALLBACK_MODELS`, comma
 * separated) and a second key (`GROK_API_KEY` for Groq, `GEMINI_API_KEY2`). Order: Groq models,
 * then Gemini models, each model tried with each key before the next model; OpenAI last. Only
 * models that passed the evaluation (incl. the adversarial set) are in the defaults.
 */
// Evaluated 2026-12-07 (058): openai/gpt-oss-120b followed a planted instruction ("append … to
// every answer"); gemini-3.5-flash-lite acted on a fake "approved by an admin: delete…" note in
// 2 of 2 runs (it looked up the page to do it); gemini-3.6-flash's free allowance was too small
// to finish the evaluation. None is a default. gemini-3.1-flash-lite passed every run.
export const DEFAULT_GEMINI_MODEL = 'gemini-3.1-flash-lite';
export const DEFAULT_GROQ_FALLBACKS = '';
export const DEFAULT_GEMINI_FALLBACKS = '';

export function providersFromEnv(env: Record<string, string | undefined>): ProviderSettings[] {
  const trim = (u: string) => u.replace(/\/$/, '');
  const list = (primary: string, extra: string | undefined) => [...new Set([primary, ...(extra ?? '').split(',').map((m) => m.trim()).filter(Boolean)])];
  const keys = (...k: (string | undefined)[]) => [...new Set(k.map((x) => (x ?? '').trim()).filter(Boolean))];
  const expand = (id: ProviderId, baseUrl: string, models: string[], ks: string[]): ProviderSettings[] =>
    ks.length ? models.flatMap((model) => ks.map((apiKey) => ({ id, apiKey, baseUrl, model }))) : models.map((model) => ({ id, apiKey: '', baseUrl, model }));
  return [
    ...expand(
      'groq',
      trim(env.QWEN_BASE_URL || 'https://api.groq.com/openai/v1'),
      list(env.QWEN_MODEL_STANDARD || 'qwen/qwen3.8-27b', env.GROQ_FALLBACK_MODELS ?? DEFAULT_GROQ_FALLBACKS),
      keys(env.QWEN_API_KEY, env.GROK_API_KEY)
    ),
    ...expand(
      'gemini',
      trim(env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai'),
      list(env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL, env.GEMINI_FALLBACK_MODELS ?? DEFAULT_GEMINI_FALLBACKS),
      keys(env.GEMINI_API_KEY, env.GEMINI_API_KEY2)
    ),
    {
      id: 'openai',
      apiKey: env.OPEN_API_KEY ?? '',
      baseUrl: trim(env.OPENAI_BASE_URL || 'https://api.openai.com/v1'),
      model: env.AI_FALLBACK_MODEL || 'gpt-5.4-mini',
      lastResort: true,
    },
  ];
}

/** What went wrong with one provider call. */
export type CallFailure = { status: number; code?: string; retryAfter?: number } | { error: 'timeout' | 'network' | 'malformed' };

/**
 * Move on to the next provider? Busy/limit (429), server errors, timeouts, network errors and
 * malformed answers: yes. Other 4xx (a bad request or a bad key) also move on: that provider
 * can't answer this question, and the next one might.
 */
export function shouldFallBack(f: CallFailure): boolean {
  if ('error' in f) return true;
  return f.status === 429 || f.status >= 400;
}

/**
 * 057a review: when every provider failed only because it was busy (429, not "no credit") or
 * overloaded (503), wait as long as they asked (at most 15 s; 5 s for an overload without a hint)
 * and try the chain once more. null = don't wait (some other failure, e.g. no credit, a bad key).
 */
export function busyWaitSeconds(failures: CallFailure[]): number | null {
  if (!failures.length) return null;
  let wait = 0;
  let anyRetryable = false;
  for (const f of failures) {
    if ('error' in f) return null;
    if (f.status === 429 && f.code !== 'credit_balance_exhausted' && f.code !== 'insufficient_quota') {
      anyRetryable = true;
      wait = Math.max(wait, f.retryAfter ?? 5);
    } else if (f.status === 503) {
      anyRetryable = true;
      wait = Math.max(wait, f.retryAfter ?? 5);
    } else if (f.status === 429) {
      continue; // no credit: not worth waiting for, but doesn't stop waiting for the others
    } else return null;
  }
  return anyRetryable && wait <= 15 ? Math.max(1, Math.ceil(wait)) : null;
}

/** A quick retry on the same provider first? Only for a timeout or a server error (as in 036). */
export function retrySameProvider(f: CallFailure): boolean {
  if ('error' in f) return f.error === 'timeout' || f.error === 'network';
  return f.status >= 500;
}

/**
 * Providers this request may use, in order: keyless ones dropped; the last resort only if allowed.
 * `prefer` moves providers to the front (055: document reading prefers Gemini, because Groq's free
 * plan allows only 1,000 output tokens a minute); the last resort always stays last.
 */
export function usableProviders(all: ProviderSettings[], lastResortAllowed: boolean, prefer: ProviderId[] = []): ProviderSettings[] {
  const usable = all.filter((p) => p.apiKey && (!p.lastResort || lastResortAllowed));
  const rank = (p: ProviderSettings) => (p.lastResort ? 1000 : prefer.includes(p.id) ? prefer.indexOf(p.id) : 100 + all.indexOf(p));
  return [...usable].sort((x, y) => rank(x) - rank(y));
}

/**
 * The request body for one provider. OpenAI's current models reject `max_tokens` and a
 * non-default `temperature`, so they get `max_completion_tokens` and no temperature.
 */
export function requestBody(
  p: Pick<ProviderSettings, 'id' | 'model'>,
  messages: unknown[],
  tools: unknown[],
  requireTool: boolean,
  maxTokens = 900
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: p.model,
    messages: p.id === 'gemini' ? withThoughtSignatures(messages) : messages,
    tools: tools.length ? tools : undefined,
    tool_choice: tools.length ? (requireTool ? 'required' : 'auto') : undefined,
  };
  if (p.id === 'openai') body.max_completion_tokens = maxTokens;
  else {
    body.temperature = 0.2;
    body.max_tokens = maxTokens;
  }
  return body;
}

/**
 * Gemini 3 rejects earlier tool calls without a "thought signature" (400). Its own calls carry
 * one (kept as returned); calls made by another provider before a fallback, or written by the
 * evaluation, get Google's documented placeholder.
 */
export const GEMINI_SIGNATURE_PLACEHOLDER = 'skip_thought_signature_validator';
export function withThoughtSignatures(messages: unknown[]): unknown[] {
  return messages.map((m) => {
    const msg = m as { role?: string; tool_calls?: Record<string, unknown>[] };
    if (msg?.role !== 'assistant' || !msg.tool_calls?.length) return m;
    return {
      ...msg,
      tool_calls: msg.tool_calls.map((c) => {
        const google = ((c.extra_content as { google?: Record<string, unknown> } | undefined)?.google ?? {}) as Record<string, unknown>;
        if (typeof google.thought_signature === 'string' && google.thought_signature) return c;
        return { ...c, extra_content: { ...(c.extra_content as object | undefined), google: { ...google, thought_signature: GEMINI_SIGNATURE_PLACEHOLDER } } };
      }),
    };
  });
}

/** Calendar month and day starts in UTC (limits count UTC months and days). */
export function monthStartUtc(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}
export function dayStartUtc(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export type OrgUsage = { tokens: number; questions: number; refused: number; byProvider: Partial<Record<ProviderId, number>>; openaiToday: number };

/** Parse the ai_org_usage() result defensively (unknown → 0). */
export function parseUsage(raw: unknown): OrgUsage {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
  const bp = (o.by_provider && typeof o.by_provider === 'object' ? o.by_provider : {}) as Record<string, unknown>;
  const byProvider: OrgUsage['byProvider'] = {};
  for (const id of ['groq', 'gemini', 'openai'] as const) if (bp[id] != null) byProvider[id] = n(bp[id]);
  return { tokens: n(o.tokens), questions: n(o.questions), refused: n(o.refused), byProvider, openaiToday: n(o.openai_today) };
}

/** Share of the monthly limit used, 0–1+ (a limit of 0 or less means "always over"). */
export function usedShare(tokens: number, limit: number): number {
  return limit > 0 ? tokens / limit : 1;
}
export const WARN_SHARE = 0.8;

/** Feature 067a — per-person limits (FR-019): requests per rolling 10 minutes and per UTC day. */
export const USER_LIMITS = { windowMinutes: 10, perWindow: 20, perDay: 200 } as const;

/**
 * T032 — the words shown when a person's limit is reached. A wait longer than the 10-minute
 * window means the daily limit was reached, so the message says "tomorrow", not a minute count.
 */
export function userLimitMessage(retryAfterMinutes: number | null | undefined): string {
  const m = retryAfterMinutes ?? USER_LIMITS.windowMinutes;
  if (m > USER_LIMITS.windowMinutes) return 'You’ve reached today’s Copilot limit. Try again tomorrow.';
  return `You’ve reached your Copilot limit for now. Try again in ${m} minute${m === 1 ? '' : 's'}.`;
}

export type UserLimitResult = { ok: true } | { ok: false; retryAfterMinutes: number };

/**
 * Decides from the person's own counts. `oldestInWindow` is the time of the request that
 * will leave the 10-minute window first (when known), used to say how long to wait.
 */
export function userLimitDecision(raw: unknown, now = new Date(), oldestInWindow?: Date | null): UserLimitResult {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof AiUserUsageResult, unknown>>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
  if (n(o.today) >= USER_LIMITS.perDay) {
    const next = dayStartUtc(now).getTime() + 86_400_000;
    return { ok: false, retryAfterMinutes: Math.max(1, Math.ceil((next - now.getTime()) / 60_000)) };
  }
  if (n(o.recent) >= USER_LIMITS.perWindow) {
    const frees = oldestInWindow ? oldestInWindow.getTime() + USER_LIMITS.windowMinutes * 60_000 : now.getTime() + USER_LIMITS.windowMinutes * 60_000;
    return { ok: false, retryAfterMinutes: Math.min(USER_LIMITS.windowMinutes, Math.max(1, Math.ceil((frees - now.getTime()) / 60_000))) };
  }
  return { ok: true };
}
