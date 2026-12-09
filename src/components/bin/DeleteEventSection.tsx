'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useConfirm } from '@/contexts/ConfirmContext';
import { BIN_DAYS, binEvent, canDeleteEvent, eventDeleteMessage, restoreEvent } from '@/lib/bin';

/**
 * Feature 066 — "Delete this event" at the end of Event details (both layouts). Shown to people
 * who may delete it (platform admins and the organisation's admins). Moves it to the bin, with an
 * Undo on the confirmation toast.
 */
export function DeleteEventSection({ eventId }: { eventId: string }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [info, setInfo] = useState<{ name: string; usesPlanner: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      if (!(await canDeleteEvent(supabase, eventId))) return;
      const [ev, prods] = await Promise.all([
        supabase.from('events').select('name').eq('id', eventId).maybeSingle(),
        supabase.from('event_products').select('product_key').eq('event_id', eventId),
      ]);
      if (!live || !ev.data) return;
      setInfo({ name: ev.data.name, usesPlanner: (prods.data ?? []).some((p) => p.product_key === 'planner') });
    })();
    return () => {
      live = false;
    };
  }, [eventId]);

  if (!info) return null;

  const onDelete = async () => {
    const ok = await confirm({
      title: 'Delete this event?',
      message: eventDeleteMessage(info.name, info.usesPlanner),
      confirmLabel: 'Move to bin',
      destructive: true,
      typeToConfirm: info.name,
    });
    if (!ok) return;
    setBusy(true);
    const r = await binEvent(supabase, eventId);
    setBusy(false);
    if (!r.ok) return void toast.error(r.message);
    toast(
      (t) => (
        <span className="flex items-center gap-3 text-sm">
          “{info.name}” is in the bin.
          <button
            type="button"
            className="font-semibold text-primary hover:underline"
            onClick={async () => {
              toast.dismiss(t.id);
              const u = await restoreEvent(supabase, eventId);
              if (!u.ok) return void toast.error(u.message);
              toast.success(`“${info.name}” is back.`);
              router.push(`/portal/events/${eventId}/dashboard`);
            }}
          >
            Undo
          </button>
        </span>
      ),
      { duration: 10_000 }
    );
    router.push('/portal/events');
  };

  return (
    <section aria-labelledby="delete-event" className="mt-8 border border-outline-variant rounded-ui-lg p-5 bg-surface-container-lowest">
      <h2 id="delete-event" className="font-semibold text-on-surface mb-1">
        Delete this event
      </h2>
      <p className="text-sm text-on-surface-variant mb-3">
        It goes to the <Link href="/portal/bin" className="text-primary hover:underline">bin</Link> for {BIN_DAYS} days, where you can restore it, and
        is then deleted for good. Attendees lose access straight away.
      </p>
      <button type="button" className="btn-danger" onClick={() => void onDelete()} disabled={busy}>
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          delete
        </span>
        {busy ? 'Deleting…' : 'Delete event'}
      </button>
    </section>
  );
}
