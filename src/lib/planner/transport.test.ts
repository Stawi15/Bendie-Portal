import { describe, expect, it } from 'vitest';
import { canDropOn, matchesMovement, occupancyTone, passengerMatches } from './transport';

describe('transport board (045)', () => {
  it('occupancy tones', () => {
    expect(occupancyTone(0, 12)).toBe('empty');
    expect(occupancyTone(3, 12)).toBe('ok');
    expect(occupancyTone(12, 12)).toBe('full');
    expect(occupancyTone(13, 12)).toBe('over');
  });
  it('drops only onto another vehicle of the same movement', () => {
    const a = { vehicleId: 1, movementId: 10 };
    expect(canDropOn(a, { id: 2, movementId: 10 })).toBe(true);
    expect(canDropOn(a, { id: 1, movementId: 10 })).toBe(false);
    expect(canDropOn(a, { id: 3, movementId: 11 })).toBe(false);
  });
  it('searches movement or passenger', () => {
    const m = { movementName: 'Airport pickup', route: 'JKIA → Hotel', vehicles: [{ assignments: [{ passengerName: 'Amina Otieno' }] }] };
    expect(matchesMovement(m, 'jkia')).toBe(true);
    expect(matchesMovement(m, 'amina')).toBe(true);
    expect(matchesMovement(m, 'zz')).toBe(false);
    expect(passengerMatches('Amina Otieno', 'otie')).toBe(true);
    expect(passengerMatches('Amina Otieno', '')).toBe(false);
  });
});
