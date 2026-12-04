'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useShell } from '@/components/shell/ShellContext';
import { useStudio2Access } from '@/lib/studio2Access';
import { mustLeaveStudio2 } from '@/lib/studio2Rules';
import { supabase } from '@/lib/supabaseClient';

/*
 * Feature 049a — the Studio 2.0 pilot in the app (developer decisions 2026-12-04: a
 * per-organisation switch, off by default; test environment first, then one client).
 */

/** Moves someone back to the current layout when their organisation isn't in the pilot. */
export function Studio2Guard() {
  const { shell, switchShell } = useShell();
  const access = useStudio2Access();
  useEffect(() => {
    if (mustLeaveStudio2(shell, access)) switchShell('v1');
  }, [shell, access, switchShell]);
  return null;
}

const inviteKey = (userId: string, orgId: string) => `bendie.studio2.invite.dismissed.${userId}.${orgId}`;

/** The current layout: a one-time invitation for members of a pilot organisation. */
export function Studio2Invite() {
  const { shell, switchShell } = useShell();
  const access = useStudio2Access();
  const { user } = useAuth();
  const { organizationId, organization } = useOrganization();
  const key = user?.id && organizationId ? inviteKey(user.id, organizationId) : null;
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    if (!key) return;
    try {
      setDismissed(window.localStorage.getItem(key) === '1');
    } catch {
      setDismissed(false);
    }
  }, [key]);

  // Only for members whose organisation is in the pilot (platform admins already know).
  if (shell !== 'v1' || access.status !== 'ready' || !access.enabled || dismissed || !key) return null;
  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(key, '1');
    } catch {
      /* shown again next visit */
    }
  };
  return (
    <div role="region" aria-label="Studio 2.0 invitation" className="mb-4 flex flex-wrap items-center gap-3 rounded-ui-lg border border-primary/30 bg-primary/5 px-4 py-3">
      <span className="material-symbols-outlined text-primary" aria-hidden="true">
        auto_awesome
      </span>
      <p className="min-w-0 flex-1 text-sm text-on-surface">
        <span className="font-semibold">Studio 2.0 is ready for {organization?.name ?? 'your organisation'}.</span> A simpler layout with a guided build, ⌘K search
        and exports. Same data; you can switch back any time.
      </p>
      <span className="flex gap-2">
        <button type="button" className="btn-secondary" onClick={dismiss}>
          Not now
        </button>
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            dismiss();
            switchShell('v2');
          }}
        >
          Try Studio 2.0
        </button>
      </span>
    </div>
  );
}

/** Platform admins: the pilot switch on an organisation's admin page. */
export function Studio2PilotCard({ organizationId, organizationName }: { organizationId: string; organizationName: string }) {
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'error'; enabled: boolean; changedAt: string | null }>({ status: 'loading', enabled: false, changedAt: null });
  const [saving, setSaving] = useState(false);
  const access = useStudio2Access();
  const { organizationId: currentOrgId } = useOrganization();

  const load = async () => {
    setState((s) => ({ ...s, status: 'loading' }));
    const { data, error } = await supabase.from('organization_studio2').select('enabled,changed_at').eq('organization_id', organizationId).maybeSingle();
    if (error) setState({ status: 'error', enabled: false, changedAt: null });
    else setState({ status: 'ready', enabled: !!data?.enabled, changedAt: data?.changed_at ?? null });
  };
  useEffect(() => {
    void load();
  }, [organizationId]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = async (enabled: boolean) => {
    setSaving(true);
    const { error } = await supabase.from('organization_studio2').upsert({ organization_id: organizationId, enabled }, { onConflict: 'organization_id' });
    setSaving(false);
    if (error) {
      toast.error('Couldn’t change the Studio 2.0 pilot. Try again.');
      return;
    }
    toast.success(enabled ? `Studio 2.0 is on for ${organizationName}` : `Studio 2.0 is off for ${organizationName}`);
    await load();
    if (organizationId === currentOrgId) access.reload();
  };

  return (
    <section aria-labelledby="studio2-pilot" className="bg-white border border-outline-variant rounded-[20px] panel-shadow p-5">
      <h2 id="studio2-pilot" className="font-semibold text-on-surface mb-1">
        Studio 2.0 pilot
      </h2>
      <p className="text-sm text-on-surface-variant mb-3">When on, this organisation’s members can switch to Studio 2.0 and see an invitation. Off: they stay on the current layout.</p>
      {state.status === 'loading' ? (
        <div className="h-9 rounded-ui-md bg-surface-container-low animate-pulse" aria-busy="true" />
      ) : state.status === 'error' ? (
        <div className="flex items-center gap-3 text-sm text-on-surface-variant">
          Couldn’t read the pilot switch.
          <button type="button" className="btn-secondary" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={state.enabled}
            aria-label="Studio 2.0 for this organisation"
            disabled={saving}
            onClick={() => void set(!state.enabled)}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 rounded-full transition-colors duration-motion-fast disabled:opacity-50 ${state.enabled ? 'bg-primary' : 'bg-outline-variant'}`}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-surface-container-lowest shadow-elev-1 transition-transform duration-motion-fast ${state.enabled ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
          </button>
          <span className="text-sm font-medium text-on-surface">{state.enabled ? 'On' : 'Off'}</span>
          {state.changedAt && <span className="text-xs text-on-surface-variant">Changed {new Date(state.changedAt).toLocaleString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>}
        </div>
      )}
    </section>
  );
}
