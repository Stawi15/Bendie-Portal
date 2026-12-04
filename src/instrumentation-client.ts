/**
 * Feature 049c — Sentry in the browser: errors and page speed (LCP, INP, CLS via browser
 * tracing). Inert unless NEXT_PUBLIC_SENTRY_DSN is set. No personal data (sentryScrub), no
 * session replay. Layout and organisation tags are kept current by <SentryTags />.
 */
import * as Sentry from '@sentry/nextjs';
import { layoutFromCookie, pageTag, scrubBreadcrumb, scrubEvent } from '@/lib/sentryScrub';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
const sampleRate = (v: string | undefined) => {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 && n <= 1 ? n : 0.2;
};
const environment = process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || 'production';

if (dsn) {
  Sentry.init({
    dsn,
    environment,
    // Sentry 11: collect nothing personal (user info, cookies, headers, bodies, query values, AI/MCP content).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    // 049c review: one page load in five everywhere (test matched production, so automated runs
    // don't use up the Sentry quota); NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE (0–1) overrides it.
    tracesSampleRate: sampleRate(process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE),
    integrations: [Sentry.browserTracingIntegration()],
    // Known before the first page load is recorded: layout (cookie) and page (address without ids).
    initialScope: { tags: { studio_layout: layoutFromCookie(document.cookie), studio_page: pageTag(window.location.pathname) } },
    beforeSend: (event) => scrubEvent(event as unknown as Record<string, unknown>) as unknown as typeof event,
    beforeSendTransaction: (event) => scrubEvent(event as unknown as Record<string, unknown>) as unknown as typeof event,
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb as unknown as Record<string, unknown>) as unknown as typeof crumb,
  });
}

export const onRouterTransitionStart = dsn ? Sentry.captureRouterTransitionStart : () => {};
