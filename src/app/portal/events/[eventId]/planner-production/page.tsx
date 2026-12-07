'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { PlannerProductionList } from '@/components/portal/PlannerProductionList';
import {
  PlannerProductionModal,
} from '@/components/portal/PlannerProductionModal';
import { CsvImportModal } from '@/components/portal/CsvImportModal';
import { getField, type ColumnSpec, type RowResult } from '@/lib/csvImport';
import { usePlannerProduction, type ConfigStatus } from '@/lib/planner/usePlannerProduction';

const PRODUCTION_STATUSES = new Set(['pending', 'ready', 'active', 'completed', 'cancelled']);

type ProductionCsvRow = {
  sessionTitle: string;
  sessionDate: string;
  dayNumber: string;
  startTime: string;
  endTime: string;
  taskType: string;
  trackName: string;
  roomName: string;
  participants: string;
  mode: string;
  micType: string;
  presentation: string;
  mainScreen: string;
  notes: string;
  stageHandNotes: string;
  guestExperience: string;
  status: string;
};

const PRODUCTION_CSV_COLUMNS: ColumnSpec[] = [
  { key: 'sessionTitle', label: 'Session Title', required: true },
  { key: 'sessionDate', label: 'Session Date (YYYY-MM-DD)', required: true },
  { key: 'dayNumber', label: 'Day Number' },
  { key: 'startTime', label: 'Start Time (HH:MM)' },
  { key: 'endTime', label: 'End Time (HH:MM)' },
  { key: 'taskType', label: 'Type' },
  { key: 'trackName', label: 'Track' },
  { key: 'roomName', label: 'Room' },
  { key: 'participants', label: 'Participants' },
  { key: 'mode', label: 'Mode' },
  { key: 'micType', label: 'Mic Type' },
  { key: 'presentation', label: 'Presentation' },
  { key: 'mainScreen', label: 'Main Screen' },
  { key: 'notes', label: 'Notes' },
  { key: 'stageHandNotes', label: 'Stage Hand Notes' },
  { key: 'guestExperience', label: 'Guest Experience' },
  { key: 'status', label: 'Status (pending/ready/active/completed/cancelled)' },
];

const PRODUCTION_CSV_SAMPLES: Record<string, string>[] = [
  {
    sessionTitle: 'Opening Keynote',
    sessionDate: '2026-08-01',
    dayNumber: '1',
    startTime: '09:00',
    endTime: '10:00',
    taskType: 'Keynote',
    trackName: 'Main',
    roomName: 'Hall A',
    participants: '',
    mode: 'In-Person',
    micType: '',
    presentation: '',
    mainScreen: '',
    notes: '',
    stageHandNotes: '',
    guestExperience: '',
    status: 'pending',
  },
];

function parseProductionCsvRow(raw: Record<string, string>, rowIndex: number): RowResult<ProductionCsvRow> {
  const errors: string[] = [];
  const sessionTitle = getField(raw, 'sessionTitle');
  if (!sessionTitle) errors.push('sessionTitle is required');
  const sessionDate = getField(raw, 'sessionDate');
  if (!sessionDate) errors.push('sessionDate is required');

  const dayNumber = getField(raw, 'dayNumber');
  if (dayNumber && Number.isNaN(Number(dayNumber))) errors.push('dayNumber must be a number');

  const startTime = getField(raw, 'startTime');
  const endTime = getField(raw, 'endTime');
  if (startTime && endTime && startTime >= endTime) errors.push('endTime must be after startTime');

  const status = getField(raw, 'status');
  if (status && !PRODUCTION_STATUSES.has(status.trim().toLowerCase())) {
    errors.push('status must be one of: pending, ready, active, completed, cancelled');
  }

  const data: ProductionCsvRow = {
    sessionTitle,
    sessionDate,
    dayNumber,
    startTime,
    endTime,
    taskType: getField(raw, 'taskType'),
    trackName: getField(raw, 'trackName'),
    roomName: getField(raw, 'roomName'),
    participants: getField(raw, 'participants'),
    mode: getField(raw, 'mode'),
    micType: getField(raw, 'micType'),
    presentation: getField(raw, 'presentation'),
    mainScreen: getField(raw, 'mainScreen'),
    notes: getField(raw, 'notes'),
    stageHandNotes: getField(raw, 'stageHandNotes'),
    guestExperience: getField(raw, 'guestExperience'),
    status,
  };
  return { rowIndex, raw, data: errors.length === 0 ? data : undefined, errors };
}

/**
 * Feature 014 — Bendie Planner Production. Fetches
 * GET /api/events/[eventId]/planner-production (list from
 * production_sessions_v + capability) and renders exactly one of the states
 * below. Identical state machine to every prior module's page.
 */

export default function PlannerProductionPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const { state, modalOpen, editing, submitting, modalError, busyId, modalResetKey, lastProductionContext, load, openCreate, openEdit, closeModal, handleSubmit, handleDelete } = usePlannerProduction(eventId);
  const importProductionRow = async (row: ProductionCsvRow) => {
    const res = await fetch(`/api/events/${eventId}/planner-production`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionTitle: row.sessionTitle,
        sessionDate: row.sessionDate,
        dayNumber: row.dayNumber ? Number(row.dayNumber) : null,
        startTime: row.startTime || null,
        endTime: row.endTime || null,
        taskType: row.taskType || null,
        trackName: row.trackName || null,
        roomName: row.roomName || null,
        isParallel: false,
        parentProductionId: null,
        participants: row.participants || null,
        mode: row.mode || null,
        micType: row.micType || null,
        presentation: row.presentation || null,
        mainScreen: row.mainScreen || null,
        notes: row.notes || null,
        stageHandNotes: row.stageHandNotes || null,
        guestExperience: row.guestExperience || null,
        status: row.status || null,
      }),
    });
    if (res.ok) return {};
    const data = await res.json().catch(() => ({}));
    return { error: data.message ?? 'Could not save this row.' };
  };
  if (state.kind === 'loading') {
    return (
      <div>
        <SectionHeader sectionKey="planner-production" />
        <div className="mt-6 space-y-3" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 bg-surface-container-low rounded-[20px] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (state.kind === 'denied') {
    return (
      <div>
        <SectionHeader sectionKey="planner-production" />
        <div className="mt-6 flex flex-col items-center justify-center text-center px-4 py-12">
          <span className="material-symbols-outlined text-5xl text-on-surface-variant mb-3">lock</span>
          <h2 className="font-headline-sm text-headline-sm text-on-surface mb-1">Couldn&apos;t load Production</h2>
          <p className="text-body-md font-body-md text-on-surface-variant max-w-sm">You may not have access to this, or you may need to sign in again.</p>
        </div>
      </div>
    );
  }

  if (state.kind === 'configuring') {
    const copy: Record<ConfigStatus, { icon: string; message: string; warn?: boolean }> = {
      pending: { icon: 'hourglass_top', message: 'Setting up Bendie Planner for this event…' },
      stale: { icon: 'support_agent', message: 'Bendie Planner setup is taking longer than expected. Please contact your administrator or support for assistance.', warn: true },
      failed: { icon: 'error', message: 'Bendie Planner setup didn’t complete. Please contact your administrator or support for assistance.', warn: true },
      unavailable: { icon: 'link_off', message: 'Bendie Planner hasn’t been fully set up for this event yet.' },
      backend_error: { icon: 'cloud_off', message: 'Couldn’t load Production right now — try again in a moment.' },
    };
    const { icon, message, warn } = copy[state.status];
    return (
      <div>
        <SectionHeader sectionKey="planner-production" />
        <div className={`mt-6 flex items-center gap-3 rounded-2xl p-4 ${warn ? 'bg-amber-50 border border-amber-200' : 'bg-surface-container-low'}`}>
          <span className={`material-symbols-outlined ${warn ? 'text-amber-600' : 'text-on-surface-variant'}`}>{icon}</span>
          <p className={`text-sm ${warn ? 'text-amber-800' : 'text-on-surface-variant'}`}>{message}</p>
        </div>
      </div>
    );
  }

  const { capability, sessions } = state;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
        <SectionHeader sectionKey="planner-production" />
        {capability.canManage && sessions.length > 0 && (
          <div className="flex gap-2">
            <button className="btn-secondary" onClick={() => setCsvModalOpen(true)}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">upload_file</span> Import spreadsheet
            </button>
            <button className="btn-primary" onClick={openCreate}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span> Add session
            </button>
          </div>
        )}
      </div>

      <div className="mt-6">
        <PlannerProductionList
          sessions={sessions}
          canManage={capability.canManage}
          busyId={busyId}
          onEdit={openEdit}
          onDelete={handleDelete}
          onAdd={openCreate}
          onImportCsv={() => setCsvModalOpen(true)}
        />
      </div>

      <PlannerProductionModal
        key={`production-modal-${modalResetKey}`}
        open={modalOpen}
        editing={editing}
        parallelOptions={sessions.map((s) => ({ id: s.id, label: s.sessionTitle ?? `Session #${s.id}` }))}
        submitting={submitting}
        serverError={modalError}
        onClose={closeModal}
        onSubmit={handleSubmit}
        presetContext={lastProductionContext}
      />
      <CsvImportModal<ProductionCsvRow>
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        onImported={load}
        title="Import Production Sessions"
        templateFilename="production-template.csv"
        columns={PRODUCTION_CSV_COLUMNS}
        sampleRows={PRODUCTION_CSV_SAMPLES}
        parseRow={parseProductionCsvRow}
        importRow={importProductionRow}
        copilotDraft={{ kind: 'production', eventId }}
      />
    </div>
  );
}
