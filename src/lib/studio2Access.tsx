'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import { supabase } from '@/lib/supabaseClient';
import { canUseStudio2, type Studio2Status } from '@/lib/studio2Rules';

/**
 * Feature 049a — who may use Studio 2.0 during the pilot (developer decision 2026-12-04):
 * platform admins always; members of an organisation whose pilot switch is on
 * (public.organization_studio2, written by platform admins only). One read per organisation,
 * shared through a provider.
 *
 * `status`: 'loading' until the organisation and the switch are read; 'error' when the read
 * failed (then nobody is moved off Studio 2.0 and the link stays hidden: a failed read is not
 * "not allowed").
 */
export type Studio2Access = { status: Studio2Status; enabled: boolean; allowed: boolean; reload: () => void };

const Ctx = createContext<Studio2Access>({ status: 'loading', enabled: false, allowed: false, reload: () => {} });
export const useStudio2Access = () => useContext(Ctx);

export function Studio2AccessProvider({ children }: { children: React.ReactNode }) {
  const { isGlobalAdmin, loading: authLoading } = useAuth();
  const { organizationId, loading: orgLoading } = useOrganization();
  const [state, setState] = useState<{ status: Studio2Access['status']; enabled: boolean }>({ status: 'loading', enabled: false });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (authLoading || orgLoading) return;
    if (!organizationId) {
      setState({ status: 'ready', enabled: false });
      return;
    }
    let cancelled = false;
    setState((s) => ({ ...s, status: 'loading' }));
    void supabase
      .from('organization_studio2')
      .select('enabled')
      .eq('organization_id', organizationId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.error('Studio 2.0 pilot switch: read failed', error);
          setState({ status: 'error', enabled: false });
        } else setState({ status: 'ready', enabled: !!data?.enabled });
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, orgLoading, organizationId, tick]);

  const value = useMemo<Studio2Access>(
    () => ({
      // Platform admins are allowed without waiting for the read.
      status: isGlobalAdmin && !authLoading ? 'ready' : state.status,
      enabled: state.enabled,
      allowed: canUseStudio2({ isGlobalAdmin, enabled: state.enabled }),
      reload,
    }),
    [isGlobalAdmin, authLoading, state, reload]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
