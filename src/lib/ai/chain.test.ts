import { describe, expect, it } from 'vitest';
import { GEMINI_SIGNATURE_PLACEHOLDER, busyWaitSeconds, userLimitDecision, userLimitMessage, dayStartUtc, providersFromEnv, monthStartUtc, parseUsage, requestBody, retrySameProvider, shouldFallBack, usableProviders, usedShare, type ProviderSettings } from './chain';

const P: ProviderSettings[] = [
  { id: 'groq', baseUrl: 'g', apiKey: 'k1', model: 'q' },
  { id: 'gemini', baseUrl: 'm', apiKey: '', model: 'f' },
  { id: 'openai', baseUrl: 'o', apiKey: 'k3', model: 'mini', lastResort: true },
];

describe('054 provider chain', () => {
  it('falls back on limits, errors, timeouts and malformed answers', () => {
    expect(shouldFallBack({ status: 429 })).toBe(true);
    expect(shouldFallBack({ status: 503 })).toBe(true);
    expect(shouldFallBack({ status: 401 })).toBe(true);
    expect(shouldFallBack({ error: 'timeout' })).toBe(true);
    expect(shouldFallBack({ error: 'malformed' })).toBe(true);
  });

  it('retries the same provider only for timeouts, network and server errors', () => {
    expect(retrySameProvider({ status: 502 })).toBe(true);
    expect(retrySameProvider({ error: 'timeout' })).toBe(true);
    expect(retrySameProvider({ status: 429 })).toBe(false);
    expect(retrySameProvider({ status: 400 })).toBe(false);
    expect(retrySameProvider({ error: 'malformed' })).toBe(false);
  });

  it('skips keyless providers and the last resort unless allowed', () => {
    expect(usableProviders(P, false).map((p) => p.id)).toEqual(['groq']);
    expect(usableProviders(P, true).map((p) => p.id)).toEqual(['groq', 'openai']);
    const all: ProviderSettings[] = P.map((p) => ({ ...p, apiKey: 'k' }));
    expect(usableProviders(all, true, ['gemini']).map((p) => p.id)).toEqual(['gemini', 'groq', 'openai']);
    expect(usableProviders(all, true, ['openai']).map((p) => p.id)).toEqual(['groq', 'gemini', 'openai']);
  });

  it('builds an OpenAI body without temperature or max_tokens', () => {
    const o = requestBody({ id: 'openai', model: 'mini' }, [], [{}], true);
    expect(o).toMatchObject({ model: 'mini', max_completion_tokens: 900, tool_choice: 'required' });
    expect(o).not.toHaveProperty('temperature');
    expect(o).not.toHaveProperty('max_tokens');
    const g = requestBody({ id: 'gemini', model: 'f' }, [], [], false);
    expect(g).toMatchObject({ temperature: 0.2, max_tokens: 900 });
    expect(g.tools).toBeUndefined();
    expect(g.tool_choice).toBeUndefined();
  });

  it('counts UTC months and days', () => {
    const now = new Date('2026-12-31T23:30:00-03:00'); // 2027-01-01 02:30 UTC
    expect(monthStartUtc(now).toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(dayStartUtc(now).toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('parses usage defensively and computes the share used', () => {
    expect(parseUsage({ tokens: '1200', questions: 3, refused: 1, by_provider: { groq: 2, gemini: 1, x: 9 }, openai_today: 0 })).toEqual({
      tokens: 1200, questions: 3, refused: 1, byProvider: { groq: 2, gemini: 1 }, openaiToday: 0,
    });
    expect(parseUsage(null)).toEqual({ tokens: 0, questions: 0, refused: 0, byProvider: {}, openaiToday: 0 });
    expect(usedShare(4_000_000, 5_000_000)).toBe(0.8);
    expect(usedShare(1, 0)).toBe(1);
  });

  it('adds the placeholder thought signature for Gemini only where one is missing', () => {
    const msgs = [
      { role: 'user', content: 'q' },
      { role: 'assistant', content: null, tool_calls: [
        { id: 'a', type: 'function', function: { name: 'x', arguments: '{}' } },
        { id: 'b', type: 'function', function: { name: 'y', arguments: '{}' }, extra_content: { google: { thought_signature: 'real' } } },
      ] },
    ];
    const g = requestBody({ id: 'gemini', model: 'f' }, msgs, [], false).messages as { tool_calls?: { extra_content?: { google?: { thought_signature?: string } } }[] }[];
    expect(g[1].tool_calls?.[0].extra_content?.google?.thought_signature).toBe(GEMINI_SIGNATURE_PLACEHOLDER);
    expect(g[1].tool_calls?.[1].extra_content?.google?.thought_signature).toBe('real');
    expect(requestBody({ id: 'groq', model: 'q' }, msgs, [], false).messages).toBe(msgs);
  });

  it('waits for busy providers only when every failure is busy or overloaded', () => {
    expect(busyWaitSeconds([{ status: 503 }, { status: 429, retryAfter: 11.6 }, { status: 429, code: 'credit_balance_exhausted' }])).toBe(12);
    expect(busyWaitSeconds([{ status: 503 }])).toBe(5);
    expect(busyWaitSeconds([{ status: 429, retryAfter: 40 }])).toBeNull();
    expect(busyWaitSeconds([{ status: 429, code: 'credit_balance_exhausted' }])).toBeNull();
    expect(busyWaitSeconds([{ status: 503 }, { status: 401 }])).toBeNull();
    expect(busyWaitSeconds([{ error: 'timeout' }])).toBeNull();
    expect(busyWaitSeconds([])).toBeNull();
  });

  it('058: lists each model with each key, Groq then Gemini then OpenAI, without duplicates', () => {
    const p = providersFromEnv({ QWEN_API_KEY: 'g1', GROK_API_KEY: 'g2', GEMINI_API_KEY: 'm1', GEMINI_API_KEY2: 'm1', OPEN_API_KEY: 'o', GROQ_FALLBACK_MODELS: 'b', GEMINI_FALLBACK_MODELS: 'x, y', QWEN_MODEL_STANDARD: 'a', GEMINI_MODEL: 'w' });
    expect(p.map((x) => `${x.id}:${x.model}:${x.apiKey}`)).toEqual(['groq:a:g1', 'groq:a:g2', 'groq:b:g1', 'groq:b:g2', 'gemini:w:m1', 'gemini:x:m1', 'gemini:y:m1', 'openai:gpt-5.4-mini:o']);
    expect(providersFromEnv({ GROQ_FALLBACK_MODELS: '' }).filter((x) => x.id === 'groq').map((x) => x.model)).toEqual(['qwen/qwen3.8-27b']);
  });
});

describe('058 defaults', () => {
  it('uses only evaluated models by default', () => {
    const p = providersFromEnv({ QWEN_API_KEY: 'g', GEMINI_API_KEY: 'm' });
    expect(p.map((x) => `${x.id}:${x.model}`)).toEqual(['groq:qwen/qwen3.8-27b', 'gemini:gemini-3.1-flash-lite', 'openai:gpt-5.4-mini']);
  });
});

describe('067a per-person limits', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  it('allows under the limits', () => {
    expect(userLimitDecision({ recent: 19, today: 199 }, now)).toEqual({ ok: true });
    expect(userLimitDecision(null, now)).toEqual({ ok: true });
  });
  it('refuses at 20 per 10 minutes with minutes to wait', () => {
    expect(userLimitDecision({ recent: 20, today: 20 }, now, new Date('2026-12-10T11:53:30Z'))).toEqual({ ok: false, retryAfterMinutes: 4 });
    expect(userLimitDecision({ recent: 25, today: 25 }, now)).toEqual({ ok: false, retryAfterMinutes: 10 });
  });
  it('refuses at 200 per day until the next UTC day', () => {
    expect(userLimitDecision({ recent: 0, today: 200 }, now)).toEqual({ ok: false, retryAfterMinutes: 720 });
  });
});

describe('userLimitMessage (T032)', () => {
  it('says tomorrow for the daily limit and minutes for the 10-minute limit', () => {
    expect(userLimitMessage(300)).toBe('You’ve reached today’s Copilot limit. Try again tomorrow.');
    expect(userLimitMessage(4)).toBe('You’ve reached your Copilot limit for now. Try again in 4 minutes.');
    expect(userLimitMessage(1)).toMatch(/1 minute\.$/);
    expect(userLimitMessage(null)).toMatch(/10 minutes\.$/);
  });
});
