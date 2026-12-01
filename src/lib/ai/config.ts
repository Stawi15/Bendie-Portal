import 'server-only';

/**
 * Feature 036 — Copilot settings (server only; never NEXT_PUBLIC_). The prototype is
 * off unless AI_ENABLED=true and the event's organisation is in AI_ALLOWED_ORGS.
 * The provider is any OpenAI-compatible endpoint (prototype: Groq serving Qwen).
 */
export const aiConfig = () => ({
  enabled: process.env.AI_ENABLED === 'true',
  allowedOrgs: (process.env.AI_ALLOWED_ORGS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  apiKey: process.env.QWEN_API_KEY ?? '',
  baseUrl: (process.env.QWEN_BASE_URL ?? 'https://api.groq.com/openai/v1').replace(/\/$/, ''),
  modelStandard: process.env.QWEN_MODEL_STANDARD ?? 'qwen/qwen3.8-27b',
  modelFast: process.env.QWEN_MODEL_FAST ?? process.env.QWEN_MODEL_STANDARD ?? 'qwen/qwen3.8-27b',
});

/** Kill switch + organisation allow-list + a key present. */
export function isCopilotEnabledFor(organizationId: string | null | undefined): boolean {
  const c = aiConfig();
  return c.enabled && !!c.apiKey && !!organizationId && c.allowedOrgs.includes(organizationId);
}
