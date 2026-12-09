'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/contexts/AuthContext';
import { BIN_DAYS } from '@/lib/bin';

/** Feature 066 — Settings: the way to the bin, for the organisation's admins and platform admins. */
export function BinSettingsCard({ organizationId }: { organizationId: string }) {
  const { isGlobalAdmin } = useAuth();
  const [show, setShow] = useState(isGlobalAdmin);
  useEffect(() => {
    if (isGlobalAdmin) return setShow(true);
    let live = true;
    void supabase.rpc('is_organization_admin', { org_id: organizationId }).then(({ data }) => live && setShow(data === true));
    return () => {
      live = false;
    };
  }, [organizationId, isGlobalAdmin]);
  if (!show) return null;
  return (
    <section aria-labelledby="bin-settings" className="bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-5">
      <h2 id="bin-settings" className="font-headline-sm text-headline-sm text-on-surface mb-1">
        Bin
      </h2>
      <p className="text-sm text-on-surface-variant mb-3">Deleted events stay in the bin for {BIN_DAYS} days, so you can restore them.</p>
      <Link href="/portal/bin" className="btn-secondary">
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          delete
        </span>
        Open the bin
      </Link>
    </section>
  );
}
