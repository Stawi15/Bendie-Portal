'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { useConfirm } from '@/contexts/ConfirmContext';
import { moveItem } from '@/lib/reorder';
import toast from 'react-hot-toast';
import { friendlyError } from '@/lib/userFacingError';
import { WELCOME_EMPTY, cleanBullets, loadWelcome, revertWelcome, saveWelcome, type InfoContentRow } from '@/lib/content/infoCenter';

/*
 * Feature 035 — the Info centre's welcome message card, moved unchanged from the Info
 * centre page so both layouts share it (data calls in src/lib/content/infoCenter.ts).
 */

// ─── Welcome bullets (info_content) ────────────────────────────────────────

/** `variant="v2"`: the same card with Studio 2.0 tokens (the current layout keeps its look). */
export function WelcomeMessageCard({ eventId, variant = 'v1' }: { eventId: string; variant?: 'v1' | 'v2' }) {
  const confirm = useConfirm();
  const [eventRow, setEventRow] = useState<InfoContentRow | null>(null);
  const [globalRow, setGlobalRow] = useState<InfoContentRow | null>(null);
  const [bullets, setBullets] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    const res = await loadWelcome(supabase, eventId);
    if ('error' in res && res.error) { toast.error('Failed to load welcome message'); setLoading(false); return; }

    const ev = res.eventRow ?? null;
    const glob = res.globalRow ?? null;
    setEventRow(ev);
    setGlobalRow(glob);
    setBullets((ev ?? glob)?.bullets ?? []);
    setLoading(false);
  };

  useEffect(() => { if (eventId) fetchData(); }, [eventId]); // eslint-disable-line react-hooks/exhaustive-deps

  const isOverride = Boolean(eventRow);
  const isInherited = !eventRow && Boolean(globalRow);

  const handleChangeBullet = (i: number, value: string) =>
    setBullets(prev => prev.map((b, idx) => (idx === i ? value : b)));
  const handleAddBullet = () => setBullets(prev => [...prev, '']);
  const handleRemoveBullet = (i: number) => setBullets(prev => prev.filter((_, idx) => idx !== i));
  const handleMoveBullet = (i: number, direction: 'up' | 'down') =>
    setBullets(prev => moveItem(prev, i, direction));

  const handleSave = async () => {
    const cleaned = cleanBullets(bullets);
    if (cleaned.length === 0) { toast.error(WELCOME_EMPTY); return; }

    setSaving(true);
    const { error } = await saveWelcome(supabase, eventId, eventRow, cleaned);
    if (error) toast.error(friendlyError(error));
    else { toast.success(eventRow ? 'Welcome message updated' : 'Event-specific welcome message saved'); fetchData(); }
    setSaving(false);
  };

  const handleRevert = async () => {
    if (!eventRow) return;
    if (!(await confirm({ message: 'Revert to the global default welcome message? This event\'s custom version will be deleted.', confirmLabel: 'Revert', destructive: true }))) return;
    const { error } = await revertWelcome(supabase, eventRow);
    if (error) toast.error(friendlyError(error)); else { toast.success('Reverted to global default'); fetchData(); }
  };

  if (loading) return <div className={`h-40 bg-surface-container-low animate-pulse mb-6 ${variant === 'v2' ? 'rounded-ui-lg' : 'rounded-[20px]'}`} />;

  return (
    <div className={variant === 'v2' ? 'bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-5 mb-6' : 'bg-white border border-[#E4EAF0] rounded-[20px] panel-shadow p-5 mb-6'}>
      <div className="flex items-center justify-between gap-3 mb-1">
        <h3 className="font-semibold text-on-surface">Welcome Message</h3>
        <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${isOverride ? 'bg-primary/10 text-primary' : 'bg-surface-container-high text-on-surface-variant'}`}>
          {isOverride ? 'Event-specific' : 'Global default'}
        </span>
      </div>
      <p className="hint mb-4">
        {isInherited
          ? 'Shown to attendees on the Info Center screen. This event has no override yet — editing and saving will create one just for this event, without affecting other events.'
          : isOverride
            ? "This event has its own version, overriding the global default."
            : 'Shown to attendees on the Info Center screen for every event that has no override of its own — editing this affects all of them.'}
      </p>

      <div className="space-y-2 mb-3">
        {bullets.map((b, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="text-on-surface-variant flex-shrink-0">•</span>
            <input className="input flex-1" value={b} onChange={e => handleChangeBullet(i, e.target.value)} placeholder="Bullet text" />
            <div className="flex items-center gap-0.5 flex-shrink-0">
              <button type="button" onClick={() => handleMoveBullet(i, 'up')} disabled={i === 0} className="p-1 rounded text-on-surface-variant hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed">
                <span className="material-symbols-outlined text-[18px]">arrow_upward</span>
              </button>
              <button type="button" onClick={() => handleMoveBullet(i, 'down')} disabled={i === bullets.length - 1} className="p-1 rounded text-on-surface-variant hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed">
                <span className="material-symbols-outlined text-[18px]">arrow_downward</span>
              </button>
              <button type="button" onClick={() => handleRemoveBullet(i)} className="p-1 rounded text-on-surface-variant hover:text-error">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          </div>
        ))}
        <button type="button" onClick={handleAddBullet} className="text-xs text-primary hover:opacity-80 font-medium">+ Add bullet</button>
      </div>

      <div className="flex gap-3 pt-3 border-t border-outline-variant">
        <button onClick={handleSave} disabled={saving} className="btn-primary text-sm">{saving ? 'Saving...' : isOverride ? 'Update' : 'Save for this event'}</button>
        {isOverride && (
          <button onClick={handleRevert} className="btn-secondary text-sm">Revert to global default</button>
        )}
      </div>
    </div>
  );
}
