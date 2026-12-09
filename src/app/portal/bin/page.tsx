'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm } from '@/contexts/ConfirmContext';
import { BIN_DAYS, daysLeft, loadBin, purgeEvent, purgeOrganization, restoreEvent, restoreOrganization, type BinItem } from '@/lib/bin';

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' });

/**
 * Feature 066 — the bin: deleted events (and, for platform admins, organisations) for 30 days.
 * Organisation admins see their organisations' events and can restore them; platform admins see
 * everything and can also delete for good now. Expired items are cleared when the bin opens.
 */
export default function BinPage() {
  const { isGlobalAdmin } = useAuth();
  const confirm = useConfirm();
  const [items, setItems] = useState<BinItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const r = await loadBin(supabase);
    if ('error' in r) return setError(r.error);
    setItems(r.items);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const restore = async (it: BinItem) => {
    setBusy(it.id);
    const r = it.kind === 'event' ? await restoreEvent(supabase, it.id) : await restoreOrganization(supabase, it.id);
    setBusy(null);
    if (!r.ok) return void toast.error(r.message);
    toast.success(`“${it.name}” is restored.`);
    void load();
  };

  const purge = async (it: BinItem) => {
    const ok = await confirm({
      title: it.kind === 'event' ? 'Delete this event for good?' : 'Delete this organisation for good?',
      message:
        it.kind === 'event'
          ? `“${it.name}” and everything in it (agenda, speakers, posts, photos, chats) is deleted now. This can’t be undone.${it.uses_planner ? '\n\nIts Bendie Planner side stays in Bendie Planner and is unlinked.' : ''}`
          : `“${it.name}”, its events in the bin, its members’ access and its settings are deleted now. This can’t be undone. People’s accounts are kept.`,
      confirmLabel: 'Delete for good',
      destructive: true,
      typeToConfirm: it.name,
    });
    if (!ok) return;
    setBusy(it.id);
    const r = it.kind === 'event' ? await purgeEvent(supabase, it.id) : await purgeOrganization(supabase, it.id);
    setBusy(null);
    if (!r.ok) return void toast.error(r.message);
    toast.success(`“${it.name}” is deleted for good.`);
    void load();
  };

  return (
    <div>
      <div className="mb-lg">
        <h1 className="font-headline-lg text-headline-lg text-on-surface">Bin</h1>
        <p className="text-body-md font-body-md text-on-surface-variant mt-1">
          Deleted {isGlobalAdmin ? 'events and organisations' : 'events'} stay here for {BIN_DAYS} days, so you can restore them. Then they’re deleted for good.
        </p>
      </div>

      {error ? (
        <div className="text-center py-10 bg-surface-container-lowest border border-outline-variant rounded-ui-lg">
          <p className="text-on-surface-variant mb-4">{error}</p>
          <button type="button" className="btn-secondary" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : items === null ? (
        <div className="animate-pulse space-y-2" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 bg-surface-container-low rounded-ui-md" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-10 bg-surface-container-lowest border border-outline-variant rounded-ui-lg">
          <p className="material-symbols-outlined text-5xl text-on-surface-variant/30 mb-2" aria-hidden="true">
            delete
          </p>
          <p className="text-on-surface-variant">The bin is empty.</p>
        </div>
      ) : (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold text-on-surface-variant border-b border-outline-variant">
                <th className="px-4 py-2">Name</th>
                {isGlobalAdmin && <th className="px-4 py-2">Organisation</th>}
                <th className="px-4 py-2">Deleted</th>
                <th className="px-4 py-2">Deleted for good</th>
                <th className="px-4 py-2 text-right">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {items.map((it) => {
                const left = daysLeft(it.purge_at);
                return (
                  <tr key={`${it.kind}:${it.id}`} className="h-row">
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-2">
                        <span className="material-symbols-outlined text-[18px] text-on-surface-variant" aria-hidden="true">
                          {it.kind === 'event' ? 'event' : 'domain'}
                        </span>
                        <span className="font-semibold text-on-surface">{it.name}</span>
                        <span className="sr-only">{it.kind === 'event' ? '(event)' : '(organisation)'}</span>
                      </span>
                      {it.uses_planner && <p className="text-xs text-on-surface-variant ml-7">Also in Bendie Planner (kept there)</p>}
                    </td>
                    {isGlobalAdmin && <td className="px-4 py-2.5 text-on-surface-variant">{it.kind === 'event' ? it.organization_name : 'Organisation'}</td>}
                    <td className="px-4 py-2.5 text-on-surface-variant whitespace-nowrap">
                      <span className="tabular-nums">{fmt(it.deleted_at)}</span>
                      {it.deleted_by_name && <span> by {it.deleted_by_name}</span>}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="tabular-nums">{fmt(it.purge_at)}</span>
                      <span className="text-on-surface-variant"> · {left === 0 ? 'today' : left === 1 ? 'in 1 day' : `in ${left} days`}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button type="button" className="btn-secondary" disabled={busy === it.id} onClick={() => void restore(it)}>
                        Restore
                      </button>
                      {isGlobalAdmin && (
                        <button type="button" className="ml-2 text-sm font-medium text-error hover:underline disabled:opacity-50" disabled={busy === it.id} onClick={() => void purge(it)}>
                          Delete now
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
