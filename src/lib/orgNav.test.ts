import { describe, expect, it } from 'vitest';
import { PLATFORM_NAV, isPlatformNavActive, orgBreadcrumbTrail } from './orgNav';

const labels = (p: string) => orgBreadcrumbTrail(p).map((c) => c.label);

describe('orgBreadcrumbTrail', () => {
  it('uses the v2 sidebar wording', () => {
    expect(labels('/portal/assets')).toEqual(['Library']);
    expect(labels('/portal/activity-log')).toEqual(['Activity']);
    expect(labels('/portal/teams')).toEqual(['People', 'Teams']);
    expect(labels('/portal/planner/events')).toEqual(['Events']);
  });
  it('shows nothing extra on Home (any product)', () => {
    expect(labels('/portal')).toEqual([]);
    expect(labels('/portal/bendie')).toEqual([]);
    expect(labels('/portal/planner/')).toEqual([]);
  });
  it('never shows a raw id', () => {
    const trail = orgBreadcrumbTrail(
      '/portal/admin/organisations/5e5e0000-0000-4000-8000-000000000001'
    );
    expect(trail).toEqual([
      { label: 'Organisations', href: '/portal/admin/organisations' },
      { label: 'Organisation details' },
    ]);
    expect(labels('/portal/something-new/5e5e0000-0000-4000-8000-000000000001')).toEqual([
      'Something new',
    ]);
  });
});

describe('platform tools (064)', () => {
  it('lists Organisations, Moderation and Games library under /portal/admin', () => {
    expect(PLATFORM_NAV.map((p) => p.label)).toEqual(['Organisations', 'Moderation', 'Games library', 'Bin']);
    expect(PLATFORM_NAV.every((p) => p.href.startsWith('/portal/'))).toBe(true);
  });

  it('keeps Organisations active on one organisation’s page, but not on a look-alike path', () => {
    expect(isPlatformNavActive('/portal/admin/organisations', '/portal/admin/organisations')).toBe(true);
    expect(isPlatformNavActive('/portal/admin/organisations/', '/portal/admin/organisations')).toBe(true);
    expect(isPlatformNavActive('/portal/admin/organisations/5e5e0000-0000-4000-8000-000000000001', '/portal/admin/organisations')).toBe(true);
    expect(isPlatformNavActive('/portal/admin/organisationsx', '/portal/admin/organisations')).toBe(false);
    expect(isPlatformNavActive('/portal/admin/games', '/portal/admin/organisations')).toBe(false);
  });

  it('names the Games library and the Bin in the breadcrumb', () => {
    expect(labels('/portal/admin/games')).toEqual(['Games library']);
    expect(labels('/portal/bin')).toEqual(['Bin']);
  });
});
