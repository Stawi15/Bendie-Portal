import { describe, expect, it } from 'vitest';
import { canUseStudio2, mustLeaveStudio2 } from './studio2Rules';

describe('Studio 2.0 pilot access (049a)', () => {
  it('platform admins always; others only when their organisation is in the pilot', () => {
    expect(canUseStudio2({ isGlobalAdmin: true, enabled: false })).toBe(true);
    expect(canUseStudio2({ isGlobalAdmin: false, enabled: true })).toBe(true);
    expect(canUseStudio2({ isGlobalAdmin: false, enabled: false })).toBe(false);
  });
  it('moves people back only on a definite "not allowed"', () => {
    expect(mustLeaveStudio2('v2', { status: 'ready', allowed: false })).toBe(true);
    expect(mustLeaveStudio2('v2', { status: 'loading', allowed: false })).toBe(false);
    expect(mustLeaveStudio2('v2', { status: 'error', allowed: false })).toBe(false);
    expect(mustLeaveStudio2('v2', { status: 'ready', allowed: true })).toBe(false);
    expect(mustLeaveStudio2('v1', { status: 'ready', allowed: false })).toBe(false);
  });
});
