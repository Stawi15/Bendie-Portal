/**
 * Feature 049c — what may leave the app in a Sentry event (privacy; doc 32 spirit). No user
 * identity, IP, cookies, headers or request bodies; email-like text replaced everywhere it can
 * appear in text. Pure and SDK-agnostic (plain objects), unit-tested in sentryScrub.test.ts.
 */
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export const scrubText = (s: string): string => s.replace(EMAIL, '[email]');

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Deep copy of plain data with every string scrubbed (bounded depth). */
export function scrubDeep<T>(v: T, depth = 0): T {
  if (depth > 6) return v;
  if (typeof v === 'string') return scrubText(v) as unknown as T;
  if (Array.isArray(v)) return v.map((x) => scrubDeep(x, depth + 1)) as unknown as T;
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrubDeep(x, depth + 1)])) as T;
  return v;
}

/** Applied to every error and transaction before it's sent. */
export function scrubEvent<E extends Obj>(event: E): E {
  const e: Obj = { ...event };
  delete e.user;
  if (isObj(e.request)) {
    const r: Obj = { ...e.request };
    delete r.cookies;
    delete r.headers;
    delete r.data;
    if (typeof r.url === 'string') r.url = scrubText(r.url);
    if (typeof r.query_string === 'string') r.query_string = scrubText(r.query_string);
    e.request = r;
  }
  for (const k of ['message', 'exception', 'breadcrumbs', 'extra', 'contexts', 'transaction'] as const) {
    if (k in e) e[k] = scrubDeep(e[k]);
  }
  return e as E;
}

export function scrubBreadcrumb<B extends Obj>(crumb: B): B {
  return scrubDeep(crumb);
}

/** The organisation tag (049c FR-C2): only the organisation's id. 071: no layout tag (one layout). */
export const studioTags = (organizationId: string | null | undefined) => ({
  studio_org: organizationId ?? 'none',
});

/** A page name without ids, e.g. /portal/events/<uuid>/agenda → /portal/events/:id/agenda. */
export const pageTag = (pathname: string) =>
  pathname
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
    .replace(/\/\d+(?=\/|$)/g, '/:n')
    .replace(/\/+$/, '') || '/';

