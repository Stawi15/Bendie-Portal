'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useConfirm } from '@/contexts/ConfirmContext';
import { BIN_DAYS, binOrganization, restoreOrganization } from '@/lib/bin';

/**
 * Feature 066 — platform admins: delete an organisation (to the bin). Only once it has no events
 * outside the bin, so nothing is lost by accident.
 */
export function DeleteOrganisationSection({ organizationId, organizationName, liveEvents }: { organizationId: string; organizationName: string; liveEvents: number }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  const onDelete = async () => {
    const ok = await confirm({
      title: 'Delete this organisation?',
      message: `“${organizationName}” goes to the bin. Its members can’t open it until it’s restored. After ${BIN_DAYS} days it’s deleted for good, with its settings and its members’ access (people’s accounts are kept). A connected Bendie Planner organisation stays in Bendie Planner.`,
      confirmLabel: 'Move to bin',
      destructive: true,
      typeToConfirm: organizationName,
    });
    if (!ok) return;
    setBusy(true);
    const r = await binOrganization(supabase, organizationId);
    setBusy(false);
    if (!r.ok) return void toast.error(r.message);
    toast(
      (t) => (
        <span className="flex items-center gap-3 text-sm">
          “{organizationName}” is in the bin.
          <button
            type="button"
            className="font-semibold text-primary hover:underline"
            onClick={async () => {
              toast.dismiss(t.id);
              const u = await restoreOrganization(supabase, organizationId);
              if (!u.ok) return void toast.error(u.message);
              toast.success(`“${organizationName}” is back.`);
              router.push(`/portal/admin/organisations/${organizationId}`);
            }}
          >
            Undo
          </button>
        </span>
      ),
      { duration: 10_000 }
    );
    router.push('/portal/admin/organisations');
  };

  return (
    <section aria-labelledby="delete-org" className="mt-4 border border-outline-variant rounded-ui-lg p-5 bg-surface-container-lowest">
      <h2 id="delete-org" className="font-semibold text-on-surface mb-1">
        Delete this organisation
      </h2>
      <p className="text-sm text-on-surface-variant mb-3">
        {liveEvents > 0
          ? `It still has ${liveEvents === 1 ? '1 event' : `${liveEvents} events`}. Delete ${liveEvents === 1 ? 'it' : 'them'} first, from each event’s details page; they go to the bin.`
          : `It goes to the bin for ${BIN_DAYS} days, where you can restore it, and is then deleted for good.`}
      </p>
      <button type="button" className="btn-danger" onClick={() => void onDelete()} disabled={busy || liveEvents > 0}>
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          delete
        </span>
        {busy ? 'Deleting…' : 'Delete organisation'}
      </button>
    </section>
  );
}
