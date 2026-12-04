/** Feature 049a — the pilot's pure rules (used by Studio2AccessProvider; unit-tested). */
import type { Shell } from '@/lib/shellLayout';

export type Studio2Status = 'loading' | 'ready' | 'error';

/** Platform admins always; others only when their organisation is in the pilot. */
export const canUseStudio2 = (a: { isGlobalAdmin: boolean; enabled: boolean }) => a.isGlobalAdmin || a.enabled;

/** Someone on Studio 2.0 who may not use it is moved back, but only on a definite answer. */
export const mustLeaveStudio2 = (shell: Shell, access: { status: Studio2Status; allowed: boolean }) => shell === 'v2' && access.status === 'ready' && !access.allowed;
