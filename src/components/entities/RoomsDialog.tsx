'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FormModal } from '@/components/portal/FormModal';
import { BreakoutRoomsEditor } from '@/components/portal/BreakoutRoomsEditor';
import { focusLatestModal } from '@/components/shell/focusTrap';
import { validateRoomForms, type BreakoutRoomForm } from '@/lib/breakoutRooms';
import type { BreakoutMode } from '@/types/database';
import type { AgendaSpeaker } from '@/lib/agenda';

/*
 * Feature 033 — "Edit rooms" from the session inspector: today's room editor in a
 * dialog, working on a copy. Done hands the rooms back to the inspector (saved with
 * the session); Cancel drops them. Portalled to <body> so it sits above the sheet
 * and the panel's Escape leaves it alone (research R4).
 */
export function RoomsDialog({
  open,
  rooms,
  mode,
  speakers,
  headcounts,
  assignedTotal,
  onDone,
  onCancel,
}: {
  open: boolean;
  rooms: BreakoutRoomForm[];
  mode: BreakoutMode;
  speakers: AgendaSpeaker[];
  headcounts: Record<string, number>;
  assignedTotal: Record<string, number>;
  onDone: (rooms: BreakoutRoomForm[], mode: BreakoutMode) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(rooms);
  const [draftMode, setDraftMode] = useState(mode);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(rooms);
    setDraftMode(mode);
    setProblem(null);
    focusLatestModal();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a fresh copy each time it opens
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const done = () => {
    const p = validateRoomForms(draft);
    if (p) return setProblem(p);
    onDone(draft, draftMode);
  };

  return createPortal(
    <FormModal open title="Breakout rooms" onClose={onCancel} maxWidthClassName="max-w-4xl">
      <BreakoutRoomsEditor
        rooms={draft}
        onChange={(r) => {
          setDraft(r);
          setProblem(null);
        }}
        facilitators={speakers}
        mode={draftMode}
        onModeChange={setDraftMode}
        headcounts={headcounts}
        assignedTotal={assignedTotal}
      />
      {problem && (
        <p role="alert" className="text-sm text-error mt-3">
          {problem}
        </p>
      )}
      <p className="text-xs text-on-surface-variant mt-3">
        Rooms are saved when you save the session.
      </p>
      <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-outline-variant">
        <button type="button" className="btn-primary" onClick={done}>
          Done
        </button>
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </FormModal>,
    document.body
  );
}
