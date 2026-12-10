import 'server-only';
import { providersFromEnv } from './chain';

/**
 * Feature 036 — Copilot settings (server only; never NEXT_PUBLIC_).
 *
 * Feature 054: providers in a fixed order (Groq → Gemini → OpenAI as the last resort), each
 * skipped when it has no key. Which organisations have the Copilot is now a database switch
 * (organization_ai); AI_ENABLED stays as the global kill switch. AI_ALLOWED_ORGS is retired.
 */
const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && v !== undefined && v !== '' ? n : d;
};

export const aiConfig = () => ({
  enabled: process.env.AI_ENABLED === 'true',
  /** Tokens per organisation per UTC month (doc 34 default). */
  monthlyTokenLimit: num(process.env.AI_MONTHLY_TOKEN_LIMIT, 5_000_000),
  /** Tokens per UTC day for the last-resort provider, across all organisations. */
  lastResortDailyTokens: num(process.env.AI_LAST_RESORT_DAILY_TOKENS, 300_000),
  providers: providersFromEnv(process.env),
  /**
   * 067a review: document text shared with the AI per message, in characters. Groq's on-demand
   * tier allows 7,000 input tokens a minute and the Copilot's own instructions use about 2,800,
   * so the default keeps one question within it. Raise it (up to 60,000) on a higher tier.
   */
  attachmentChars: Math.min(60_000, Math.max(2_000, num(process.env.AI_ATTACHMENT_MAX_CHARS, 12_000))),
});

/** Global switch on and at least one provider has a key (the organisation switch is checked separately). */
export function copilotConfigured(): boolean {
  const c = aiConfig();
  return c.enabled && c.providers.some((p) => !!p.apiKey);
}
