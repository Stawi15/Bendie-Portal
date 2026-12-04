import { describe, expect, it } from 'vitest';
import { eventPageProduct, missingEventProduct, showProductTags, switchPlace } from './productSwitchV2';
import { v2Section } from '@/lib/eventAreas';
import { EVENT_SECTIONS } from '@/lib/eventSectionMeta';

describe('Studio 2.0 product switch (051)', () => {
  it('event pages take the page’s own product', () => {
    expect(eventPageProduct('planner-people')).toBe('planner');
    expect(eventPageProduct('planner-logistics')).toBe('planner');
    expect(eventPageProduct('run-of-show')).toBe('planner');
    expect(eventPageProduct('team-access')).toBe('planner');
    expect(eventPageProduct('planner-overview')).toBe('planner');
    expect(eventPageProduct('agenda')).toBe('bendie');
    expect(eventPageProduct('members')).toBe('bendie');
    expect(eventPageProduct('facilitators')).toBe('bendie');
  });
  it('event-wide pages are neutral', () => {
    for (const k of ['dashboard', 'everyone', 'activity-log', 'modules', 'bendie-planner', undefined, 'unknown-page']) expect(eventPageProduct(k)).toBeNull();
  });
  it('knows the event, the Home and organisation pages', () => {
    expect(switchPlace('/portal/events/e1/planner-people', null)).toEqual({ eventId: 'e1', product: 'planner', onHome: false });
    expect(switchPlace('/portal/events/e1/agenda', 'planner')).toEqual({ eventId: 'e1', product: 'bendie', onHome: false });
    expect(switchPlace('/portal', null)).toEqual({ eventId: null, product: null, onHome: true });
    expect(switchPlace('/portal/planner/', 'planner')).toEqual({ eventId: null, product: null, onHome: true });
    expect(switchPlace('/portal/planner/events', 'planner')).toEqual({ eventId: null, product: 'planner', onHome: false });
    expect(switchPlace('/portal/people', null)).toEqual({ eventId: null, product: null, onHome: false });
  });

  it('052: notes a product the organisation has but the event lacks', () => {
    expect(missingEventProduct(['bendie'], { bendie: true, planner: true })).toBe('planner');
    expect(missingEventProduct(['planner'], { bendie: true, planner: true })).toBe('bendie');
    expect(missingEventProduct(['bendie'], { bendie: true, planner: false })).toBeNull();
    expect(missingEventProduct(['bendie', 'planner'], { bendie: true, planner: true })).toBeNull();
    expect(missingEventProduct([], { bendie: true, planner: true })).toBeNull();
    expect(missingEventProduct(['bendie'], null)).toBeNull();
  });
  it('052: Planner tags only on both-product events; the Planner link page is set-up', () => {
    expect(showProductTags(['bendie', 'planner'])).toBe(true);
    expect(showProductTags(['planner'])).toBe(false);
    const link = v2Section(EVENT_SECTIONS.find((s) => s.key === 'bendie-planner')!);
    expect(link).toMatchObject({ label: 'Planner link & sync', icon: 'link', area: 'setup' });
    expect(v2Section(EVENT_SECTIONS.find((s) => s.key === 'basics')!).label).toBe('Event details');
  });
});
