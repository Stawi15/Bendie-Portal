'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { PlannerAgendaList } from '@/components/portal/PlannerAgendaList';
import { PlannerAgendaModal } from '@/components/portal/PlannerAgendaModal';
import { CsvImportModal } from '@/components/portal/CsvImportModal';
import { getField, type ColumnSpec, type RowResult } from '@/lib/csvImport';
import { usePlannerAgenda, orNull, browserTimeZone, type ConfigStatus } from '@/lib/planner/usePlannerAgenda';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

type AgendaCsvRow = {
  date: string;
  start_time: string;
  end_time: string;
  title: string;
  subtitle: string;
  speakers: string;
  mc: string;
  room: string;
  track: string;
  type: string;
  day_label: string;
  day_number: string;
  description: string;
  notes: string;
};

const AGENDA_CSV_COLUMNS: ColumnSpec[] = [
  { key: 'date', label: 'Date (YYYY-MM-DD)', required: true },
  { key: 'start_time', label: 'Start Time (HH:MM)' },
  { key: 'end_time', label: 'End Time (HH:MM)' },
  { key: 'title', label: 'Title', required: true },
  { key: 'subtitle', label: 'Subtitle' },
  { key: 'speakers', label: 'Speakers' },
  { key: 'mc', label: 'MC' },
  { key: 'room', label: 'Room' },
  { key: 'track', label: 'Track' },
  { key: 'type', label: 'Type (e.g. session, break, meal)' },
  { key: 'day_label', label: 'Day Label' },
  { key: 'day_number', label: 'Day Number' },
  { key: 'description', label: 'Description' },
  { key: 'notes', label: 'Notes' },
];

const AGENDA_CSV_SAMPLES: Record<string, string>[] = [
  { date: '2026-11-03', start_time: '08:00', end_time: '09:00', title: 'Arrival & registration', subtitle: '', speakers: '', mc: 'Jane Smith', room: 'Foyer', track: '', type: 'arrival', day_label: 'Day 1', day_number: '1', description: '', notes: '' },
  { date: '2026-11-03', start_time: '09:00', end_time: '10:00', title: 'Opening keynote', subtitle: 'Why this year matters', speakers: 'David Otieno', mc: '', room: 'Hall A', track: 'Main', type: 'session', day_label: 'Day 1', day_number: '1', description: '', notes: '' },
];

/** Mirrors the server's validation (src/lib/plannerAgenda.ts) so bad rows are flagged before import. */
function parseAgendaCsvRow(raw: Record<string, string>, rowIndex: number): RowResult<AgendaCsvRow> {
  const errors: string[] = [];
  const data = Object.fromEntries(AGENDA_CSV_COLUMNS.map((c) => [c.key, getField(raw, c.key)])) as AgendaCsvRow;
  if (!data.title) errors.push('title is required');
  if (!data.date) errors.push('date is required');
  else if (!DATE_RE.test(data.date) || Number.isNaN(Date.parse(data.date))) errors.push('date must be YYYY-MM-DD');
  if (data.start_time && !TIME_RE.test(data.start_time)) errors.push('start_time must be HH:MM');
  if (data.end_time && !TIME_RE.test(data.end_time)) errors.push('end_time must be HH:MM');
  if (data.start_time && data.end_time && data.end_time <= data.start_time) errors.push('end_time must be after start_time');
  if (data.day_number && !(Number.isInteger(Number(data.day_number)) && Number(data.day_number) >= 1)) errors.push('day_number must be a whole number of 1 or more');
  return { rowIndex, raw, data: errors.length === 0 ? data : undefined, errors };
}

/**
 * Feature 018 — Planner Agenda. The Planner event's programme
 * (`event_agenda_items`), authored here for any Planner event — the only way to
 * build it from the Portal for Planner-only events. Same state machine as the
 * Production page; items pushed from a Bendie Agenda are read-only.
 */
export default function PlannerAgendaPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [csvOpen, setCsvOpen] = useState(false);
  const { state, modalOpen, editing, submitting, modalError, busyId, resetKey, lastDate, load, openCreate, openEdit, closeModal, handleSubmit, handleDelete } = usePlannerAgenda(eventId);
  const importRow = async (row: AgendaCsvRow) => {
    const res = await fetch(`/api/events/${eventId}/planner-agenda`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: row.title,
        date: row.date,
        startTime: row.start_time || null,
        endTime: row.end_time || null,
        dayNumber: row.day_number ? Number(row.day_number) : null,
        dayLabel: orNull(row.day_label),
        subtitle: orNull(row.subtitle),
        speakers: orNull(row.speakers),
        mc: orNull(row.mc),
        roomName: orNull(row.room),
        trackName: orNull(row.track),
        itemType: orNull(row.type),
        description: orNull(row.description),
        notes: orNull(row.notes),
        timeZone: browserTimeZone(),
      }),
    });
    if (res.ok) return {};
    const data = await res.json().catch(() => ({}));
    return { error: data.message ?? 'Could not save this row.' };
  };
  if (state.kind === 'loading') {
    return (
      <div>
        <SectionHeader sectionKey="planner-agenda" />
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
        <SectionHeader sectionKey="planner-agenda" />
        <div className="mt-6 flex flex-col items-center justify-center text-center px-4 py-12">
          <span className="material-symbols-outlined text-5xl text-on-surface-variant mb-3">lock</span>
          <h2 className="font-headline-sm text-headline-sm text-on-surface mb-1">Couldn&apos;t load the agenda</h2>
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
      backend_error: { icon: 'cloud_off', message: 'Couldn’t load the agenda right now — try again in a moment.' },
    };
    const { icon, message, warn } = copy[state.status] ?? copy.backend_error;
    return (
      <div>
        <SectionHeader sectionKey="planner-agenda" />
        <div className={`mt-6 flex items-center gap-3 rounded-2xl p-4 ${warn ? 'bg-amber-50 border border-amber-200' : 'bg-surface-container-low'}`}>
          <span className={`material-symbols-outlined ${warn ? 'text-amber-600' : 'text-on-surface-variant'}`}>{icon}</span>
          <p className={`text-sm ${warn ? 'text-amber-800' : 'text-on-surface-variant'}`}>{message}</p>
        </div>
      </div>
    );
  }

  const { canManage, items } = state;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
        <SectionHeader sectionKey="planner-agenda" />
        {canManage && items.length > 0 && (
          <div className="flex gap-2">
            <button className="btn-secondary" onClick={() => setCsvOpen(true)}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">upload_file</span> Import spreadsheet
            </button>
            <button className="btn-primary" onClick={openCreate}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span> Add item
            </button>
          </div>
        )}
      </div>

      <div className="mt-6">
        <PlannerAgendaList items={items} canManage={canManage} busyId={busyId} onEdit={openEdit} onDelete={handleDelete} onAdd={openCreate} onImportCsv={() => setCsvOpen(true)} />
      </div>

      <PlannerAgendaModal
        open={modalOpen}
        editing={editing}
        submitting={submitting}
        error={modalError}
        resetKey={resetKey}
        lastDate={lastDate}
        onClose={closeModal}
        onSubmit={handleSubmit}
      />

      {canManage && (
        <CsvImportModal<AgendaCsvRow>
          open={csvOpen}
          onClose={() => setCsvOpen(false)}
          onImported={load}
          title="Import Agenda"
          templateFilename="planner-agenda-template.csv"
          columns={AGENDA_CSV_COLUMNS}
          sampleRows={AGENDA_CSV_SAMPLES}
          parseRow={parseAgendaCsvRow}
          importRow={importRow}
        />
      )}
    </div>
  );
}
