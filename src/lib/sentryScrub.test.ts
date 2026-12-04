import { describe, expect, it } from 'vitest';
import { scrubBreadcrumb, scrubEvent, scrubText, studioTags } from './sentryScrub';

describe('Sentry privacy (049c)', () => {
  it('replaces email-like text', () => {
    expect(scrubText('Failed for jane.doe@example.co.ke and X@Y.ORG')).toBe('Failed for [email] and [email]');
    expect(scrubText('no email here')).toBe('no email here');
  });

  it('drops user, cookies, headers and bodies; scrubs messages, exceptions and URLs', () => {
    const e = scrubEvent({
      user: { id: 'u1', email: 'a@b.co', ip_address: '1.2.3.4' },
      request: { url: 'https://x/portal?e=a@b.co', cookies: { sb: 'tok' }, headers: { Authorization: 'Bearer t' }, data: { password: 'p' }, method: 'GET' },
      message: 'hello a@b.co',
      exception: { values: [{ type: 'Error', value: 'invite a@b.co failed' }] },
      extra: { nested: { list: ['c@d.io'] } },
      tags: { studio_layout: 'v2' },
    });
    expect(e.user).toBeUndefined();
    expect(e.request).toEqual({ url: 'https://x/portal?e=[email]', method: 'GET' });
    expect(e.message).toBe('hello [email]');
    expect((e.exception as { values: { value: string }[] }).values[0].value).toBe('invite [email] failed');
    expect(e.extra).toEqual({ nested: { list: ['[email]'] } });
    expect(e.tags).toEqual({ studio_layout: 'v2' });
  });

  it('scrubs breadcrumbs and makes layout/org tags', () => {
    expect(scrubBreadcrumb({ message: 'clicked a@b.co', data: { to: '/x?m=a@b.co' } })).toEqual({ message: 'clicked [email]', data: { to: '/x?m=[email]' } });
    expect(studioTags('v2', 'org-1')).toEqual({ studio_layout: 'v2', studio_org: 'org-1' });
    expect(studioTags('weird', null)).toEqual({ studio_layout: 'v1', studio_org: 'none' });
  });
});
