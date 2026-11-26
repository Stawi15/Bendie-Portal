'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { Avatar } from '@/components/portal/Avatar';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { RowActionsMenu } from '@/components/portal/RowActionsMenu';
import { CsvImportModal } from '@/components/portal/CsvImportModal';
import { FormModal } from '@/components/portal/FormModal';
import { type RowResult } from '@/lib/csvImport';
import { moveItem } from '@/lib/reorder';
import { useConfirm } from '@/contexts/ConfirmContext';
import { useAuth } from '@/contexts/AuthContext';
import toast from 'react-hot-toast';
import { friendlyError } from '@/lib/userFacingError';
import { BreakoutRoomsEditor } from '@/components/portal/BreakoutRoomsEditor';
import { BreakoutAssignmentsModal } from '@/components/portal/BreakoutAssignmentsModal';
import { SpeakersPanel } from '@/components/agenda/SessionSpeakersPanel';
import {
  BREAKOUT_MODE_LABELS,
  newRoomForm,
  roomsFromRows,
  type BreakoutRoomForm,
  type BreakoutRoomItemRow,
  type BreakoutRoomRow,
} from '@/lib/breakoutRooms';
import type { BreakoutMode } from '@/types/database';
import {
  AGENDA_CSV_COLUMNS,
  AGENDA_CSV_SAMPLES,
  BLOCK_ACCENT,
  BLOCK_COLOR,
  BLOCK_TYPES,
  BLOCK_TYPE_LABELS,
  EMPTY_SESSION_FORM as EMPTY_FORM,
  dateKeyOf,
  deleteSession,
  formatDateLabel,
  formatTimeOnly,
  importAgendaAll,
  leadSpeakerId,
  listAgenda,
  loadAgendaRights,
  listSessionSpeakerLinks,
  nextSessionForm,
  parseAgendaCsvRow as parseAgendaRow,
  refineAgendaCsv,
  reloadSessionForRetry,
  saveSession,
  saveSuccessMessage,
  sessionToForm,
  usesMoreOptions,
  validateSessionForm,
  validateSessionRooms,
  type AgendaCsvRow,
  type AgendaSession as Session,
  type AgendaSpeaker as Facilitator,
  type AssignmentRow,
  type SessionForm,
  type SessionSpeakerLink as SessionSpeaker,
} from '@/lib/agenda';

/*
 * Feature 033 — the Agenda page in the current layout (v1): today's page, moved
 * from the route unchanged apart from its data calls and rules, which now come
 * from the shared agenda module (src/lib/agenda.ts).
 */

export function AgendaPageV1() {
  const { eventId } = useParams<{ eventId: string }>();
  const confirm = useConfirm();
  const { isGlobalAdmin, loading: authLoading } = useAuth();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [facilitators, setFacilitators] = useState<Facilitator[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Session | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<SessionForm>(EMPTY_FORM);
  const [speakers, setSpeakers] = useState<SessionSpeaker[]>([]);
  const [originalSpeakerIds, setOriginalSpeakerIds] = useState<Set<string>>(new Set());
  // Feature 021 — rooms live in agenda_breakout_rooms/_items; assignments drive headcounts.
  const [roomRows, setRoomRows] = useState<BreakoutRoomRow[]>([]);
  const [itemRows, setItemRows] = useState<BreakoutRoomItemRow[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [attendeeIds, setAttendeeIds] = useState<Set<string>>(new Set());
  const [breakoutRooms, setBreakoutRooms] = useState<BreakoutRoomForm[]>([]);
  const [breakoutMode, setBreakoutMode] = useState<BreakoutMode>('attendee_choice');
  const [isBreakout, setIsBreakout] = useState(false);
  const [peopleSession, setPeopleSession] = useState<Session | null>(null);
  // Feature 021 FR-034 — which controls this person can use (null while checking; fails closed).
  const [rights, setRights] = useState<{ canEditSessions: boolean; canManageBreakouts: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [csvOpen, setCsvOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  // Feature 016: field-level validation + 'More options' disclosure for rarer settings.
  const [fieldErrors, setFieldErrors] = useState<{ title?: string; starts_at?: string; ends_at?: string }>({});
  const [moreOpen, setMoreOpen] = useState(false);

  const fetchData = async () => {
    const r = await listAgenda(supabase, eventId);
    if (r.errors.sessions) toast.error('Failed to load agenda');
    else setSessions(r.sessions);
    setFacilitators(r.speakers);
    if (r.errors.rooms) toast.error('Failed to load breakout rooms');
    // Headcounts and the remove-room warning depend on these; say so rather than showing 0.
    if (r.errors.assignments) toast.error('We couldn’t load who is in each room, so room headcounts may be wrong. Refresh to try again.');
    if (r.errors.speakers) toast.error('Failed to load speakers');
    setRoomRows(r.roomRows);
    setItemRows(r.itemRows);
    setAssignments(r.assignments);
    setAttendeeIds(r.attendeeIds);
    setLoading(false);
  };

  useEffect(() => { if (eventId) fetchData(); }, [eventId]);

  // FR-034: platform admin or organisation admin edits sessions; event hosts/organisers also manage breakouts.
  useEffect(() => {
    if (!eventId || authLoading) return;
    if (isGlobalAdmin) {
      setRights({ canEditSessions: true, canManageBreakouts: true });
      return;
    }
    let cancelled = false;
    setRights(null);
    loadAgendaRights(supabase, eventId, false).then((r) => {
      if (cancelled) return;
      if (!r) {
        toast.error('We couldn’t check your permissions, so the agenda is read-only. Refresh to try again.');
        setRights({ canEditSessions: false, canManageBreakouts: false });
        return;
      }
      setRights(r);
    });
    return () => {
      cancelled = true;
    };
  }, [eventId, isGlobalAdmin, authLoading]);

  const canEditSessions = rights?.canEditSessions === true;
  const canManageBreakouts = rights?.canManageBreakouts === true;

  const roomsBySession = new Map<string, BreakoutRoomRow[]>();
  for (const r of roomRows) roomsBySession.set(r.session_id, [...(roomsBySession.get(r.session_id) ?? []), r]);
  // Headcount = current attendees only; the delete warning counts every assignment (Feature 021 R6).
  const headcountByRoom: Record<string, number> = {};
  const assignedTotalByRoom: Record<string, number> = {};
  for (const a of assignments) {
    assignedTotalByRoom[a.room_id] = (assignedTotalByRoom[a.room_id] ?? 0) + 1;
    if (attendeeIds.has(a.user_id)) headcountByRoom[a.room_id] = (headcountByRoom[a.room_id] ?? 0) + 1;
  }

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setSpeakers([]);
    setOriginalSpeakerIds(new Set());
    setBreakoutRooms([]);
    setBreakoutMode('attendee_choice');
    setIsBreakout(false);
    setFieldErrors({});
    setMoreOpen(false);
    setShowForm(true);
  };

  const handleFormatChange = async (toBreakout: boolean) => {
    if (toBreakout === isBreakout) return;
    if (toBreakout) {
      setIsBreakout(true);
      if (breakoutRooms.length === 0) setBreakoutRooms([newRoomForm()]);
      return;
    }
    if (breakoutRooms.length > 0) {
      const people = breakoutRooms.reduce((n, r) => n + (r.isNew ? 0 : assignedTotalByRoom[r.id] ?? 0), 0);
      const ok = await confirm({
        title: 'Make this a regular session',
        message: `This removes its ${breakoutRooms.length} breakout room${breakoutRooms.length !== 1 ? 's' : ''}${
          people > 0 ? ` and unassigns ${people} ${people === 1 ? 'person' : 'people'}` : ''
        } when you save.`,
        confirmLabel: 'Remove rooms',
        destructive: true,
      });
      if (!ok) return;
    }
    setBreakoutRooms([]);
    setIsBreakout(false);
  };

  const openEdit = async (s: Session) => {
    setEditing(s);
    setForm(sessionToForm(s));
    const sessionRooms = roomsBySession.get(s.id) ?? [];
    setBreakoutRooms(roomsFromRows(sessionRooms, itemRows.filter((i) => sessionRooms.some((r) => r.id === i.room_id))));
    setBreakoutMode(s.breakout_mode ?? 'attendee_choice');
    setIsBreakout(sessionRooms.length > 0);
    setFieldErrors({});
    // Never hide settings this session already uses.
    setMoreOpen(usesMoreOptions(s));
    setSpeakers([]);
    setOriginalSpeakerIds(new Set());
    setShowForm(true);

    const links = await listSessionSpeakerLinks(supabase, s.id);
    if (links.error) { toast.error('Failed to load speakers'); return; }
    const loaded: SessionSpeaker[] = links.data ?? [];
    setSpeakers(loaded);
    setOriginalSpeakerIds(new Set(loaded.map((l) => l.dbId as string)));
  };

  const set = (field: keyof SessionForm) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm(prev => ({ ...prev, [field]: e.target.value }));

  // Speaker handlers
  const handleAddSpeaker = (facilitatorId: string, speakerType: string) =>
    setSpeakers(prev => [...prev, { key: crypto.randomUUID(), dbId: null, facilitator_id: facilitatorId, speaker_type: speakerType }]);
  const handleRemoveSpeaker = (key: string) => setSpeakers(prev => prev.filter(s => s.key !== key));
  const handleMoveSpeaker = (key: string, direction: 'up' | 'down') =>
    setSpeakers(prev => moveItem(prev, prev.findIndex(s => s.key === key), direction));
  const handleChangeSpeakerType = (key: string, speakerType: string) =>
    setSpeakers(prev => prev.map(s => (s.key === key ? { ...s, speaker_type: speakerType } : s)));

  const handleSave = async (keepOpen = false) => {
    const errors = validateSessionForm(form);
    setFieldErrors(errors);
    if (errors.title || errors.starts_at || errors.ends_at) return;
    const roomProblem = validateSessionRooms(isBreakout, breakoutRooms);
    if (roomProblem) { toast.error(roomProblem); return; }

    setSaving(true);

    const result = await saveSession(supabase, {
      eventId,
      editingId: editing?.id ?? null,
      form,
      speakers,
      originalSpeakerIds,
      rooms: breakoutRooms,
      mode: breakoutMode,
      hadRooms: !!editing && (roomsBySession.get(editing.id)?.length ?? 0) > 0,
      displayOrder: sessions.length,
      onWarning: (message) => toast.error(message),
    });

    if (!result.ok && result.stage === 'session') { toast.error(result.message); setSaving(false); return; }
    if (!result.ok) {
      toast.error(result.message);
      // Keep the form open with the organiser's room edits; the session row now exists.
      if (!editing) {
        const retry = await reloadSessionForRetry(supabase, result.sessionId);
        if (retry.session) setEditing(retry.session);
        // Speakers were inserted already; reload them so a retry updates instead of re-adding.
        setSpeakers(retry.links);
        setOriginalSpeakerIds(new Set(retry.links.map((l) => l.dbId as string)));
      }
      fetchData();
      setSaving(false);
      return;
    }

    toast.success(saveSuccessMessage(!!editing, result.removedPeople));
    if (keepOpen && !editing) {
      // Feature 016 — Save & Add Another (see nextSessionForm).
      setForm(nextSessionForm(form));
      setSpeakers([]);
      setOriginalSpeakerIds(new Set());
      setBreakoutRooms([]);
      setBreakoutMode('attendee_choice');
      setIsBreakout(false);
      setFieldErrors({});
    } else {
      setShowForm(false);
    }
    fetchData();
    setSaving(false);
  };

  const handleDelete = async (id: string, title: string) => {
    if (!(await confirm({ message: `Delete "${title}"?`, confirmLabel: 'Delete', destructive: true }))) return;
    const { error } = await deleteSession(supabase, id);
    if (error) toast.error(friendlyError(error as Parameters<typeof friendlyError>[0]));
    else { toast.success('Deleted'); fetchData(); }
  };

  const parseAgendaCsvRow = (raw: Record<string, string>, rowIndex: number): RowResult<AgendaCsvRow> =>
    parseAgendaRow(raw, rowIndex, facilitators);

  const importAgendaRows = (rows: AgendaCsvRow[]) => importAgendaAll(supabase, eventId, rows, sessions);

  const searched = sessions.filter(s => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    const fac = facilitators.find(f => f.id === leadSpeakerId(s));
    return (
      s.title.toLowerCase().includes(q) ||
      (s.description ?? '').toLowerCase().includes(q) ||
      (s.location ?? '').toLowerCase().includes(q) ||
      (fac?.full_name ?? '').toLowerCase().includes(q)
    );
  });

  const dateGroups = (() => {
    const map = new Map<string, { count: number; sample: string }>();
    for (const s of searched) {
      const key = dateKeyOf(s.starts_at);
      const entry = map.get(key);
      if (entry) entry.count += 1;
      else map.set(key, { count: 1, sample: s.starts_at });
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([key, { count, sample }]) => ({ key, count, label: formatDateLabel(sample) }));
  })();

  const allDateCount = new Set(sessions.map((x) => dateKeyOf(x.starts_at))).size;
  // A selected day that the search no longer matches falls back to the first matching day.
  const effectiveDate = (selectedDate && dateGroups.some((d) => d.key === selectedDate) ? selectedDate : null) ?? dateGroups[0]?.key ?? null;
  const filtered = effectiveDate ? searched.filter(s => dateKeyOf(s.starts_at) === effectiveDate) : searched;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <SectionHeader
          sectionKey="agenda"
          desc={sessions.length === 0 ? undefined : `${sessions.length} session${sessions.length !== 1 ? 's' : ''} across ${allDateCount} day${allDateCount !== 1 ? 's' : ''}`}
        />
        {rights === null ? (
          <div className="h-9 w-56 rounded-lg bg-surface-container-low animate-pulse" aria-hidden="true" />
        ) : canEditSessions ? (
          <div className="flex gap-2 flex-shrink-0">
            <button onClick={() => setCsvOpen(true)} className="btn-secondary">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">upload_file</span> Import spreadsheet
            </button>
            <button onClick={openAdd} className="btn-primary">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span> Add session
            </button>
          </div>
        ) : null}
      </div>

      {/* Form modal */}
      <FormModal open={showForm} onClose={() => setShowForm(false)} title={editing ? 'Edit Session' : 'New Session'}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="agenda-title">Session Title *</label>
              <input
                id="agenda-title"
                className={`input ${fieldErrors.title ? 'border-error' : ''}`}
                value={form.title}
                onChange={(e) => { set('title')(e); if (fieldErrors.title) setFieldErrors((p) => ({ ...p, title: undefined })); }}
                placeholder="Opening Keynote"
                aria-invalid={!!fieldErrors.title}
                aria-describedby={fieldErrors.title ? 'agenda-title-error' : undefined}
              />
              {fieldErrors.title && <p id="agenda-title-error" className="text-xs text-error mt-1">{fieldErrors.title}</p>}
            </div>
            <div>
              <label className="label" htmlFor="agenda-start">Start *</label>
              <input
                id="agenda-start"
                type="datetime-local"
                className={`input ${fieldErrors.starts_at ? 'border-error' : ''}`}
                value={form.starts_at}
                onChange={(e) => { set('starts_at')(e); setFieldErrors((p) => ({ ...p, starts_at: undefined, ends_at: undefined })); }}
                aria-invalid={!!fieldErrors.starts_at}
                aria-describedby={fieldErrors.starts_at ? 'agenda-start-error' : undefined}
              />
              {fieldErrors.starts_at && <p id="agenda-start-error" className="text-xs text-error mt-1">{fieldErrors.starts_at}</p>}
            </div>
            <div>
              <label className="label" htmlFor="agenda-end">End *</label>
              <input
                id="agenda-end"
                type="datetime-local"
                className={`input ${fieldErrors.ends_at ? 'border-error' : ''}`}
                value={form.ends_at}
                min={form.starts_at || undefined}
                onChange={(e) => { set('ends_at')(e); setFieldErrors((p) => ({ ...p, ends_at: undefined })); }}
                aria-invalid={!!fieldErrors.ends_at}
                aria-describedby={fieldErrors.ends_at ? 'agenda-end-error' : undefined}
              />
              {fieldErrors.ends_at && <p id="agenda-end-error" className="text-xs text-error mt-1">{fieldErrors.ends_at}</p>}
            </div>
            <div>
              <label className="label">Session Type</label>
              <select className="input" value={form.block_type} onChange={set('block_type')}>
                {BLOCK_TYPES.map(t => <option key={t} value={t}>{BLOCK_TYPE_LABELS[t] ?? t}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Location</label>
              <input className="input" value={form.location} onChange={set('location')} placeholder="Main Hall" />
            </div>
            <div className="sm:col-span-2">
              <label className="label">Description</label>
              <textarea className="input h-20 resize-none" value={form.description} onChange={set('description')} placeholder="Session description..." data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false" />
            </div>
          </div>

          {/* Feature 021 — a session is either regular (everyone together) or a breakout that splits
              into parallel rooms; the room editor only appears for breakouts. */}
          <fieldset className="border-t border-outline-variant mt-4 pt-3">
            <legend className="text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wide mb-2">Session format</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {([
                { value: false, icon: 'groups', label: 'Regular session', hint: 'Everyone attends together.' },
                { value: true, icon: 'meeting_room', label: 'Breakout session', hint: 'Splits into parallel rooms; each attendee goes to one.' },
              ] as const).map((opt) => (
                <label
                  key={opt.label}
                  className={`flex items-start gap-2 rounded-xl border p-3 cursor-pointer transition ${
                    isBreakout === opt.value ? 'border-primary/40 bg-primary/5' : 'border-outline-variant hover:border-primary/30'
                  }`}
                >
                  <input type="radio" name="session-format" className="mt-1" checked={isBreakout === opt.value} onChange={() => handleFormatChange(opt.value)} />
                  <span className="material-symbols-outlined text-[20px] text-on-surface-variant mt-0.5" aria-hidden="true">{opt.icon}</span>
                  <span>
                    <span className="block text-sm font-medium text-on-surface">{opt.label}</span>
                    <span className="block text-xs text-on-surface-variant">{opt.hint}</span>
                  </span>
                </label>
              ))}
            </div>
            {isBreakout && (
              <BreakoutRoomsEditor
                rooms={breakoutRooms}
                onChange={setBreakoutRooms}
                facilitators={facilitators}
                mode={breakoutMode}
                onModeChange={setBreakoutMode}
                headcounts={headcountByRoom}
                assignedTotal={assignedTotalByRoom}
              />
            )}
            {isBreakout && editing && (roomsBySession.get(editing.id)?.length ?? 0) > 0 && (
              <button type="button" className="btn-secondary text-sm mt-3" onClick={() => setPeopleSession(editing)}>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">group</span> Manage people in these rooms
              </button>
            )}
          </fieldset>

          <SpeakersPanel
            facilitators={facilitators}
            speakers={speakers}
            onAdd={handleAddSpeaker}
            onRemove={handleRemoveSpeaker}
            onMove={handleMoveSpeaker}
            onChangeType={handleChangeSpeakerType}
          />

          {/* Feature 016 density pass — rarer settings (audience, accent colour)
              behind a disclosure; opened automatically when the session already uses them. */}
          <details className="border-t border-outline-variant mt-4 pt-3 group" open={moreOpen} onToggle={(e) => setMoreOpen((e.target as HTMLDetailsElement).open)}>
            <summary className="cursor-pointer select-none text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wide flex items-center gap-1">
              <span className="material-symbols-outlined text-[18px] transition-transform group-open:rotate-90" aria-hidden="true">chevron_right</span>
              More options
              <span className="normal-case tracking-normal font-normal text-xs text-on-surface-variant/80 ml-1">Audience, accent colour</span>
            </summary>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 mt-3">
              <div>
                <label className="label">Audience</label>
                <input className="input" value={form.audience} onChange={set('audience')} placeholder="everyone" />
                <p className="hint">Shown as a pill on the session in the attendee app.</p>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex-1">
                  <label className="label">Accent Colour</label>
                  <input className="input font-mono" value={form.accent_color} onChange={set('accent_color')} placeholder="#3B82F6" />
                  <p className="hint">Leave empty to use the session type&apos;s colour.</p>
                </div>
                <input
                  type="color"
                  aria-label="Pick accent colour"
                  value={form.accent_color || '#3B82F6'}
                  onChange={e => setForm(p => ({ ...p, accent_color: e.target.value }))}
                  className="mt-6 w-9 h-9 rounded-lg cursor-pointer border border-outline-variant p-0.5"
                />
              </div>
            </div>
          </details>

          <div className="flex gap-3 mt-4 pt-4 border-t border-outline-variant flex-wrap">
            <button onClick={() => handleSave(false)} disabled={saving} className="btn-primary">{saving ? 'Saving...' : editing ? 'Update' : 'Add Session'}</button>
            {!editing && (
              <button onClick={() => handleSave(true)} disabled={saving} className="btn-secondary">
                {saving ? 'Saving...' : 'Save & Add Another'}
              </button>
            )}
            <button onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
          </div>
      </FormModal>

      {loading ? (
        <div className="animate-pulse space-y-2">{[1, 2, 3, 4].map(i => <div key={i} className="h-14 bg-surface-container-low rounded-xl" />)}</div>
      ) : sessions.length === 0 ? (
        <div className="text-center py-10 px-6 bg-white border border-[#E4EAF0] rounded-[20px] panel-shadow">
          <p className="material-symbols-outlined text-5xl text-on-surface-variant/30 mb-2" aria-hidden="true">calendar_month</p>
          <p className="font-medium text-on-surface">No sessions yet</p>
          <p className="text-sm text-on-surface-variant mt-1 max-w-md mx-auto">
            {canEditSessions
              ? 'Build the programme attendees see in the app’s Agenda. Add sessions one by one, or bring in your whole schedule from a spreadsheet.'
              : 'The programme attendees see in the app’s Agenda will appear here.'}
          </p>
          {canEditSessions && (
            <div className="flex flex-wrap justify-center gap-2 mt-4">
              <button onClick={openAdd} className="btn-primary">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span> Add session
              </button>
              <button onClick={() => setCsvOpen(true)} className="btn-secondary">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">upload_file</span> Import spreadsheet
              </button>
            </div>
          )}
        </div>
      ) : (
        <div>
          {/* Feature 016 density pass — dates as compact horizontal chips (was a 220px side rail);
              same "one day at a time" behaviour, counts follow the search. */}
          <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-3">
            <div role="tablist" aria-label="Agenda days" className="flex gap-1.5 overflow-x-auto custom-scrollbar pb-1 lg:pb-0 flex-1 min-w-0">
              {dateGroups.map(d => {
                const active = d.key === effectiveDate;
                return (
                  <button
                    key={d.key}
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedDate(d.key)}
                    className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap border transition ${
                      active
                        ? 'bg-primary/10 text-primary border-primary/30'
                        : 'text-on-surface-variant border-outline-variant bg-white hover:border-primary/30 hover:text-on-surface'
                    }`}
                  >
                    {d.label}
                    <span className={`text-[11px] font-bold px-1.5 rounded-full ${active ? 'bg-primary text-white' : 'bg-surface-container-low text-on-surface-variant'}`}>
                      {d.count}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="lg:w-72 flex-shrink-0">
              <input
                type="search"
                aria-label="Search sessions"
                placeholder="Search title, location, speaker…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="input w-full"
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-10 bg-white border border-[#E4EAF0] rounded-[20px] panel-shadow">
              <p className="material-symbols-outlined text-5xl text-on-surface-variant/30 mb-2" aria-hidden="true">search</p>
              <p className="text-on-surface-variant">No sessions match your search.</p>
            </div>
          ) : (
            <div className="bg-white border border-[#E4EAF0] rounded-[20px] panel-shadow">
              <div className="hidden md:grid grid-cols-[112px_minmax(0,1fr)_minmax(0,160px)_minmax(0,180px)_40px] gap-4 px-4 py-2 border-b border-outline-variant text-xs font-semibold text-on-surface-variant">
                <span>Time</span>
                <span>Session</span>
                <span>Location</span>
                <span>Speaker</span>
                <span className="sr-only">Actions</span>
              </div>
              <ul className="divide-y divide-outline-variant/40">
                {filtered.map(s => {
                  const fac = facilitators.find(f => f.id === leadSpeakerId(s));
                  const accent = s.accent_color || (s.block_type ? BLOCK_ACCENT[s.block_type] : undefined) || '#3B82F6';
                  const sessionRooms = roomsBySession.get(s.id) ?? [];
                  const roomCount = sessionRooms.length;
                  return (
                    <li
                      key={s.id}
                      className="relative grid grid-cols-[minmax(0,1fr)_40px] md:grid-cols-[112px_minmax(0,1fr)_minmax(0,160px)_minmax(0,180px)_40px] gap-x-4 gap-y-1 items-center pl-4 pr-2 py-2.5 hover:bg-surface-container-low/40 transition-colors"
                    >
                      <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r" style={{ backgroundColor: accent }} aria-hidden="true" />
                      <p className="text-sm font-semibold text-on-surface tabular-nums whitespace-nowrap md:col-auto col-span-1">
                        {formatTimeOnly(s.starts_at)}–{formatTimeOnly(s.ends_at)}
                      </p>
                      <div className="min-w-0 row-start-2 col-start-1 md:row-auto md:col-auto">
                        {canEditSessions ? (
                          <button
                            type="button"
                            onClick={() => openEdit(s)}
                            className="text-left text-sm font-semibold text-on-surface hover:text-primary truncate max-w-full block focus-visible:outline-none focus-visible:underline"
                            title={`Edit ${s.title}`}
                          >
                            {s.title}
                          </button>
                        ) : (
                          <p className="text-sm font-semibold text-on-surface truncate">{s.title}</p>
                        )}
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {s.block_type && (
                            <span className={`inline-block text-[10px] font-bold uppercase tracking-wider px-1.5 py-px rounded ${BLOCK_COLOR[s.block_type] ?? 'bg-surface-container-low text-on-surface-variant'}`}>
                              {BLOCK_TYPE_LABELS[s.block_type] ?? s.block_type}
                            </span>
                          )}
                          {roomCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase tracking-wider px-1.5 py-px rounded bg-tertiary-fixed text-on-tertiary-fixed-variant">
                              <span className="material-symbols-outlined text-[12px]" aria-hidden="true">meeting_room</span> Breakout · {roomCount} room{roomCount !== 1 ? 's' : ''}
                            </span>
                          )}
                          {roomCount > 0 && (
                            <span className="text-[11px] text-on-surface-variant">{BREAKOUT_MODE_LABELS[s.breakout_mode]?.label}</span>
                          )}
                        </div>
                        {roomCount > 0 && (
                          <p className="text-xs text-on-surface-variant truncate mt-0.5" title={sessionRooms.map((r) => r.name).join(' · ')}>
                            {sessionRooms.map((r) => r.name).join(' · ')}
                          </p>
                        )}
                      </div>
                      <p className="text-sm text-on-surface-variant truncate row-start-3 col-start-1 md:row-auto md:col-auto">
                        <span className="md:hidden material-symbols-outlined text-[14px] align-[-2px] mr-0.5" aria-hidden="true">location_on</span>
                        {s.location || (roomCount > 0
                          ? `${roomCount} room${roomCount !== 1 ? 's' : ''}`
                          : <span className="text-on-surface-variant/50">—</span>)}
                      </p>
                      <div className="flex items-center gap-2 min-w-0 row-start-4 col-start-1 md:row-auto md:col-auto">
                        {fac ? (
                          <>
                            <Avatar name={fac.full_name} email={fac.email} size={22} />
                            <span className="text-sm text-on-surface truncate">{fac.full_name}</span>
                          </>
                        ) : (
                          <span className="text-sm text-on-surface-variant/60">No speaker</span>
                        )}
                      </div>
                      <div className="row-start-1 col-start-2 md:row-auto md:col-auto justify-self-end">
                        {(canEditSessions || (canManageBreakouts && roomCount > 0)) && (
                          <RowActionsMenu
                            label={`Actions for ${s.title}`}
                            actions={[
                              ...(canManageBreakouts && roomCount > 0
                                ? [{ label: 'Manage people', icon: 'group', onSelect: () => setPeopleSession(s) }]
                                : []),
                              ...(canEditSessions
                                ? [
                                    { label: 'Edit', icon: 'edit', onSelect: () => openEdit(s) },
                                    { label: 'Delete', icon: 'delete', destructive: true, onSelect: () => handleDelete(s.id, s.title) },
                                  ]
                                : []),
                            ]}
                          />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      <BreakoutAssignmentsModal
        open={peopleSession !== null}
        onClose={() => setPeopleSession(null)}
        onChanged={fetchData}
        eventId={eventId}
        session={peopleSession}
      />

      <CsvImportModal<AgendaCsvRow>
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        onImported={fetchData}
        title="Import Agenda Sessions"
        templateFilename="agenda-template.csv"
        columns={AGENDA_CSV_COLUMNS}
        sampleRows={AGENDA_CSV_SAMPLES}
        parseRow={parseAgendaCsvRow}
        refineResults={refineAgendaCsv}
        importRow={async () => ({ error: 'Sessions are imported together.' })}
        importAll={importAgendaRows}
      />
    </div>
  );
}
