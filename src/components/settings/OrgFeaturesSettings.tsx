'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/contexts/AuthContext';
import { CopilotOrgCard } from '@/components/copilot/CopilotOrgCard';
import { OnOffState } from '@/components/form/OnOffState';
import { useTours } from '@/components/tour/TourProvider';

/**
 * Feature 065 — organisation Settings: the Copilot (071 removed the Studio 2.0 switch).
 * Platform admins get the same switch as Platform › Organisations; everyone else sees whether
 * it is on (members may read their organisation's switch; only platform admins change it).
 */
export function OrgFeaturesSettings({ organizationId, organizationName }: { organizationId: string; organizationName: string }) {
  const { isGlobalAdmin } = useAuth();
  if (isGlobalAdmin) {
    return (
      <section aria-labelledby="org-features" className="space-y-3">
        <div>
          <h2 id="org-features" className="font-headline-sm text-headline-sm text-on-surface">
            Copilot
          </h2>
          <p className="text-sm text-on-surface-variant mt-1">
            You’re a platform admin, so you can change it here or in Platform › Organisations.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2 items-start">
          <CopilotOrgCard organizationId={organizationId} organizationName={organizationName} />
        </div>
      </section>
    );
  }
  return <OrgFeaturesReadOnly organizationId={organizationId} />;
}

function OrgFeaturesReadOnly({ organizationId }: { organizationId: string }) {
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'error'; copilot: boolean }>({ status: 'loading', copilot: false });
  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }));
    const a = await supabase.from('organization_ai').select('enabled').eq('organization_id', organizationId).maybeSingle();
    if (a.error) return setState({ status: 'error', copilot: false });
    setState({ status: 'ready', copilot: !!a.data?.enabled });
  }, [organizationId]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section aria-labelledby="org-features" className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-5">
      <h2 id="org-features" className="font-headline-sm text-headline-sm text-on-surface mb-1">
        Copilot
      </h2>
      <p className="text-sm text-on-surface-variant mb-3">Stawi turns this on for your organisation. To change it, contact your Stawi account manager.</p>
      {state.status === 'loading' ? (
        <div className="h-14 rounded-ui-md bg-surface-container-low animate-pulse max-w-sm" aria-busy="true" />
      ) : state.status === 'error' ? (
        <div className="flex items-center gap-3 text-sm text-on-surface-variant">
          Couldn’t read these settings.
          <button type="button" className="btn-secondary" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : (
        <dl className="space-y-2 max-w-sm text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-on-surface">Copilot</dt>
            <dd><OnOffState on={state.copilot} /></dd>
          </div>
        </dl>
      )}
    </section>
  );
}

/** Feature 065 — replay the guided tours. */
export function ToursSettings() {
  const tours = useTours();
  if (!tours) return null;
  return (
    <section aria-labelledby="tours-settings" className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-5">
      <h2 id="tours-settings" className="font-headline-sm text-headline-sm text-on-surface mb-1">
        Tours
      </h2>
      <p className="text-sm text-on-surface-variant mb-3">A short walk through what’s where. Also in ⌘K.</p>
      <div className="flex flex-wrap gap-2">
        {tours.available.map((t) => (
          <button key={t.id} type="button" className="btn-secondary" onClick={() => tours.start(t.id)}>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              tour
            </span>
            {t.replayLabel}
          </button>
        ))}
      </div>
    </section>
  );
}
