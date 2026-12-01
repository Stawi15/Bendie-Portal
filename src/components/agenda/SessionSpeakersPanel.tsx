'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import {
  SPEAKER_TYPES,
  SPEAKER_TYPE_LABELS,
  type AgendaSpeaker as Facilitator,
  type SessionSpeakerLink as SessionSpeaker,
} from '@/lib/agenda';

/*
 * Feature 033 — a session's speakers (add, role, reorder, remove), moved unchanged
 * from the Agenda page so the current layout and the session inspector share it.
 */

// ─── Speakers panel ─────────────────────────────────────────────────────────

export function SpeakersPanel({
  facilitators,
  speakers,
  onAdd,
  onRemove,
  onMove,
  onChangeType,
}: {
  facilitators: Facilitator[];
  speakers: SessionSpeaker[];
  onAdd: (facilitatorId: string, speakerType: string) => void;
  onRemove: (key: string) => void;
  onMove: (key: string, direction: 'up' | 'down') => void;
  onChangeType: (key: string, speakerType: string) => void;
}) {
  const [addFid, setAddFid] = useState('');
  const [addType, setAddType] = useState('speaker');
  const availableFacilitators = facilitators.filter(f => !speakers.some(s => s.facilitator_id === f.id));

  return (
    <div className="border-t border-outline-variant mt-4 pt-3">
      <h3 className="text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wide mb-2">Speakers</h3>
      {speakers.length === 0 ? (
        <p className="text-sm text-on-surface-variant/70 italic mb-3">No speakers assigned yet.</p>
      ) : (
        <div className="space-y-2 mb-3">
          {speakers.map((sp, i) => {
            const fac = facilitators.find(f => f.id === sp.facilitator_id);
            return (
              <div key={sp.key} className="flex items-center gap-3 bg-surface-container-low rounded-xl p-3">
                <span className="text-sm font-medium text-on-surface flex-1 min-w-0 truncate">{fac?.full_name ?? 'Unknown speaker'}</span>
                <select className="input text-xs w-auto py-1" value={sp.speaker_type} onChange={e => onChangeType(sp.key, e.target.value)}>
                  {SPEAKER_TYPES.map(t => <option key={t} value={t}>{SPEAKER_TYPE_LABELS[t]}</option>)}
                </select>
                <div className="flex items-center gap-0.5 flex-shrink-0">
                  <button type="button" onClick={() => onMove(sp.key, 'up')} disabled={i === 0} className="p-1 rounded text-on-surface-variant hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed">
                    <span className="material-symbols-outlined text-[18px]">arrow_upward</span>
                  </button>
                  <button type="button" onClick={() => onMove(sp.key, 'down')} disabled={i === speakers.length - 1} className="p-1 rounded text-on-surface-variant hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed">
                    <span className="material-symbols-outlined text-[18px]">arrow_downward</span>
                  </button>
                  <button type="button" onClick={() => onRemove(sp.key)} className="p-1 rounded text-on-surface-variant hover:text-error">
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex-1 min-w-[160px]">
          <label className="label text-xs">Speaker</label>
          <select className="input text-sm" value={addFid} onChange={e => setAddFid(e.target.value)}>
            <option value="">— Select —</option>
            {availableFacilitators.map(f => <option key={f.id} value={f.id}>{f.full_name}</option>)}
          </select>
        </div>
        <div className="w-36">
          <label className="label text-xs">Role</label>
          <select className="input text-sm" value={addType} onChange={e => setAddType(e.target.value)}>
            {SPEAKER_TYPES.map(t => <option key={t} value={t}>{SPEAKER_TYPE_LABELS[t]}</option>)}
          </select>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!addFid) { toast.error('Select a speaker'); return; }
            onAdd(addFid, addType);
            setAddFid('');
            setAddType('speaker');
          }}
          className="btn-secondary text-sm"
        >
          Add
        </button>
      </div>
    </div>
  );
}
