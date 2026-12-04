import { describe, expect, it } from 'vitest';
import { vehicleDeleteBlockedMessage } from './vehicleMessages';

describe('vehicle delete message (050)', () => {
  it('asks to unassign the passengers still on board', () => {
    expect(vehicleDeleteBlockedMessage(1)).toBe('Unassign the 1 passenger on this vehicle first.');
    expect(vehicleDeleteBlockedMessage(3)).toBe('Unassign the 3 passengers on this vehicle first.');
  });
  it('explains history-only vehicles instead of a dead end', () => {
    expect(vehicleDeleteBlockedMessage(0)).toMatch(/trip history/);
    expect(vehicleDeleteBlockedMessage(0)).not.toMatch(/Unassign/);
  });
});
