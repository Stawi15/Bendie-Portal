import { describe, expect, it } from 'vitest';
import { eventPageProduct, switchPlace } from './productSwitchV2';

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
});
