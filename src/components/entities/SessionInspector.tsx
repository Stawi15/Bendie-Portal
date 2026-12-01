'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { friendlyError } from '@/lib/userFacingError';
import { useConfirm } from '@/contexts/ConfirmContext';
import { moveItem } from '@/lib/reorder';
import { StatusBadge } from '@/components/data/StatusBadge';
import { useDirtyGuard } from '@/components/form/DirtyGuard';
import { resolverFrom } from '@/components/form/resolverFrom';
import { SpeakersPanel } from '@/components/agenda/SessionSpeakersPanel';
import { RoomsDialog } from '@/components/entities/RoomsDialog';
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
  BLOCK_TYPES,
  BLOCK_TYPE_LABELS,
  EMPTY_SESSION_FORM,
  conflictText,
  deleteSession,
  findConflicts,
  listSessionRooms,
  listSessionSpeakerLinks,
  nextSessionForm,
  reloadSessionForRetry,
  saveSession,
  saveSuccessMessage,
  sessionToForm,
  toConflictInput,
  usesMoreOptions,
  validateSessionForm,
  validateSessionRooms,
  type AgendaSession,
  type AgendaSpeaker,
  type EventDates,
  type SessionForm,
  type SessionSpeakerLink,
} from '@/lib/agenda';

/*
 * Feature 033 — the session inspector (Studio 2.0 layout). Replaces the edit
 * modal: today's fields, rules and messages (rules live in src/lib/agenda.ts),
 * speakers with roles and order, the session format with a rooms summary
 * ("Edit rooms" opens today's room editor), live conflict warnings for the
 * unsaved values, and a read-only mode. Rendered inside <RightPanel.Portal>; the
 * page owns opening, closing and the address. Unsaved fields, speakers and rooms
 * all count for the unsaved-changes guard.
 */

const resolver = resolverFrom<SessionForm>(validateSessionForm);
const DRAFT_ID = '__draft__';

const speakersKey = (list: SessionSpeakerLink[]) =>
  JSON.stringify(list.map((s) => [s.dbId, s.facilitator_id, s.speaker_type]));
const roomsKey = (rooms: BreakoutRoomForm[], mode: BreakoutMode, isBreakout: boolean) =>
  JSON.stringify([isBreakout, rooms.length > 0 ? mode : null, rooms]);

function Field({
  id,
  label,
  error,
  hint,
  children,
  wide,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {children}
      {hint && <p className="hint">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="text-xs text-error mt-1">
          {error}
        </p>
      )}
    </div>
  );
}

export function SessionInspector({
  eventId,
  session,
  sessions,
  speakers,
  roomRows,
  itemRows,
  headcounts,
  assignedTotal,
  eventDates,
  canEdit,
  canManageBreakouts,
  onSaved,
  onDeleted,
  onCancel,
  onManagePeople,
}: {
  eventId: string;
  /** null = adding a new session. */
  session: AgendaSession | null;
  sessions: AgendaSession[];
  speakers: AgendaSpeaker[];
  roomRows: BreakoutRoomRow[];
  itemRows: BreakoutRoomItemRow[];
  headcounts: Record<string, number>;
  assignedTotal: Record<string, number>;
  eventDates: EventDates | null;
  canEdit: boolean;
  canManageBreakouts: boolean;
  /**
   * After a save. `savedId` is the session now saved; `stayNew` = Save & add another
   * (keep the inspector on a new session). The page reloads the agenda.
   */
  onSaved: (savedId: string, wasNew: boolean, stayNew: boolean) => Promise<void> | void;
  onDeleted: () => void;
  onCancel: () => void;
  onManagePeople: (session: AgendaSession) => void;
}) {
  const confirm = useConfirm();
  // The session row this inspector writes to: the opened one, or the one a failed
  // "rooms" step created for a new session (so a retry updates instead of re-adding).
  const [currentId, setCurrentId] = useState<string | null>(session?.id ?? null);
  const isNew = session === null;

  const savedRooms = useMemo(() => (session ? roomRows.filter((r) => r.session_id === session.id) : []), [session, roomRows]);
  const initialRooms = useMemo(
    () => roomsFromRows(savedRooms, itemRows.filter((i) => savedRooms.some((r) => r.id === i.room_id))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the rooms as opened
    [session?.id]
  );

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<SessionForm>({
    defaultValues: session ? sessionToForm(session) : EMPTY_SESSION_FORM,
    resolver,
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  // ── Speakers (loaded when the session opens) ─────────────────────────────
  const [links, setLinks] = useState<SessionSpeakerLink[]>([]);
  const [originalLinkIds, setOriginalLinkIds] = useState<Set<string>>(new Set());
  const [linksLoaded, setLinksLoaded] = useState(isNew);
  const savedLinksKey = useRef(speakersKey([]));
  const applyLoadedLinks = (loaded: SessionSpeakerLink[]) => {
    setLinks(loaded);
    setOriginalLinkIds(new Set(loaded.map((l) => l.dbId as string)));
    savedLinksKey.current = speakersKey(loaded);
    setLinksLoaded(true);
  };
  // Load once per session opened — not on every agenda refresh, which would
  // overwrite speakers added since (the page passes a new object after each load).
  const sessionId = session?.id ?? null;
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    listSessionSpeakerLinks(supabase, sessionId).then((r) => {
      if (cancelled) return;
      if (r.error) return void toast.error('Failed to load speakers');
      applyLoadedLinks(r.data ?? []);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per session opened
  }, [sessionId]);

  // ── Format and rooms ─────────────────────────────────────────────────────
  const [rooms, setRooms] = useState<BreakoutRoomForm[]>(initialRooms);
  const [mode, setMode] = useState<BreakoutMode>(session?.breakout_mode ?? 'attendee_choice');
  const [isBreakout, setIsBreakout] = useState(initialRooms.length > 0);
  const savedRoomsKey = useRef(roomsKey(initialRooms, session?.breakout_mode ?? 'attendee_choice', initialRooms.length > 0));
  const [roomsOpen, setRoomsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(session ? usesMoreOptions(session) : false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);

  const extraDirty =
    speakersKey(links) !== savedLinksKey.current || roomsKey(rooms, mode, isBreakout) !== savedRoomsKey.current;
  useDirtyGuard(canEdit && (isDirty || extraDirty) && !saving && !isSubmitting);

  const handleFormatChange = async (toBreakout: boolean) => {
    if (toBreakout === isBreakout) return;
    if (toBreakout) {
      setIsBreakout(true);
      if (rooms.length === 0) setRooms([newRoomForm()]);
      return;
    }
    if (rooms.length > 0) {
      const people = rooms.reduce((n, r) => n + (r.isNew ? 0 : (assignedTotal[r.id] ?? 0)), 0);
      const ok = await confirm({
        title: 'Make this a regular session',
        message: `This removes its ${rooms.length} breakout room${rooms.length !== 1 ? 's' : ''}${
          people > 0 ? ` and unassigns ${people} ${people === 1 ? 'person' : 'people'}` : ''
        } when you save.`,
        confirmLabel: 'Remove rooms',
        destructive: true,
      });
      if (!ok) return;
    }
    setRooms([]);
    setIsBreakout(false);
  };

  // ── Live conflicts for the unsaved values ────────────────────────────────
  const [startsAt, endsAt, location] = watch(['starts_at', 'ends_at', 'location']);
  const titleById = useMemo(() => new Map(sessions.map((s) => [s.id, s.title])), [sessions]);
  const speakerName = (id: string) => speakers.find((f) => f.id === id)?.full_name || 'A speaker';
  const conflicts = useMemo(() => {
    const start = new Date(startsAt);
    const end = new Date(endsAt);
    if (!startsAt || !endsAt || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];
    const draftId = currentId ?? DRAFT_ID;
    const others = sessions.filter((s) => s.id !== currentId).map(toConflictInput);
    const draft = {
      id: draftId,
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      location: location || null,
      // Until the saved links load, use the stored speakers so nothing flickers.
      speakerIds: linksLoaded ? links.map((l) => l.facilitator_id) : session ? toConflictInput(session).speakerIds : [],
    };
    return findConflicts([...others, draft], eventDates).get(draftId) ?? [];
  }, [startsAt, endsAt, location, links, linksLoaded, sessions, currentId, eventDates, session]);

  // ── Save, delete ─────────────────────────────────────────────────────────
  const save = async (values: SessionForm, stayNew: boolean) => {
    const roomProblem = validateSessionRooms(isBreakout, rooms);
    if (roomProblem) return void toast.error(roomProblem);
    setSaving(true);
    const wasNew = currentId === null || isNew;
    const result = await saveSession(supabase, {
      eventId,
      editingId: currentId,
      form: values,
      speakers: links,
      originalSpeakerIds: originalLinkIds,
      rooms,
      mode,
      hadRooms: !!currentId && roomRows.some((r) => r.session_id === currentId),
      displayOrder: sessions.length,
      onWarning: (m) => toast.error(m),
    });
    if (!result.ok) {
      toast.error(result.message);
      if (result.stage === 'rooms' && currentId === null) {
        // The session row exists now; keep the organiser's edits and retry as an update.
        const retry = await reloadSessionForRetry(supabase, result.sessionId);
        setCurrentId(result.sessionId);
        setLinks(retry.links);
        setOriginalLinkIds(new Set(retry.links.map((l) => l.dbId as string)));
      }
      setSaving(false);
      return;
    }
    toast.success(saveSuccessMessage(!wasNew, result.removedPeople));
    if (stayNew && wasNew) {
      // Save & add another: a fresh session after this one (see nextSessionForm).
      const next = nextSessionForm(values);
      reset(next);
      setCurrentId(null);
      setLinks([]);
      setOriginalLinkIds(new Set());
      savedLinksKey.current = speakersKey([]);
      setRooms([]);
      setMode('attendee_choice');
      setIsBreakout(false);
      savedRoomsKey.current = roomsKey([], 'attendee_choice', false);
    } else {
      reset(values);
      // Pick up the ids of speakers and rooms just added, so a second save updates
      // them instead of adding them again (a re-added room would lose its people).
      const [savedLinks, savedRooms] = await Promise.all([
        listSessionSpeakerLinks(supabase, result.sessionId),
        listSessionRooms(supabase, result.sessionId),
      ]);
      if (savedLinks.data) applyLoadedLinks(savedLinks.data);
      else savedLinksKey.current = speakersKey(links);
      if (savedRooms) {
        const fresh = roomsFromRows(savedRooms.roomRows, savedRooms.itemRows);
        setRooms(fresh);
        setIsBreakout(fresh.length > 0);
        const freshMode = fresh.length > 0 ? mode : 'attendee_choice';
        setMode(freshMode);
        savedRoomsKey.current = roomsKey(fresh, freshMode, fresh.length > 0);
      } else {
        savedRoomsKey.current = roomsKey(rooms, mode, isBreakout);
      }
    }
    setSaving(false);
    await onSaved(result.sessionId, wasNew, stayNew && wasNew);
  };

  const onSubmit = handleSubmit((values) => save(values, false));
  const onSaveAndAdd = handleSubmit((values) => save(values, true));

  const onDelete = async () => {
    if (!session) return;
    if (!(await confirm({ message: `Delete "${session.title}"?`, confirmLabel: 'Delete', destructive: true }))) return;
    setDeleting(true);
    const { error } = await deleteSession(supabase, session.id);
    setDeleting(false);
    if (error) return void toast.error(friendlyError(error as Parameters<typeof friendlyError>[0]));
    toast.success('Deleted');
    reset(sessionToForm(session));
    savedLinksKey.current = speakersKey(links);
    savedRoomsKey.current = roomsKey(rooms, mode, isBreakout);
    onDeleted();
  };

  const fieldProps = (name: keyof SessionForm) => ({
    id: `session-${name}`,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `session-${name}-error` : undefined,
    className: `input ${errors[name] ? 'border-error' : ''}`,
  });

  const accent = watch('accent_color');
  const title = watch('title');
  const busy = saving || isSubmitting || deleting;
  const savedRoomCount = savedRooms.length;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col min-h-full">
      <div className="mb-4">
        <p className="font-semibold text-on-surface break-words">
          {title?.trim() || (isNew ? 'New session' : 'Untitled session')}
        </p>
        {!canEdit && <p className="text-xs text-on-surface-variant mt-0.5">You can view this session. Only admins can change it.</p>}
      </div>

      {conflicts.length > 0 && (
        <section aria-label="Conflicts" className="mb-4 rounded-ui-md border border-status-warning-border bg-status-warning-bg p-3">
          <StatusBadge.Warning>
            {conflicts.length} conflict{conflicts.length === 1 ? '' : 's'}
          </StatusBadge.Warning>
          <ul className="mt-2 space-y-1 text-sm text-status-warning-fg">
            {conflicts.map((c, i) => (
              <li key={i}>{conflictText(c, (id) => titleById.get(id) ?? 'another session', speakerName)}</li>
            ))}
          </ul>
          <p className="text-xs text-on-surface-variant mt-2">You can still save; this is a warning.</p>
        </section>
      )}

      <fieldset disabled={!canEdit || busy} className="min-w-0">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
          <Field id="session-title" label="Session title (required)" error={errors.title?.message} wide>
            <input {...fieldProps('title')} {...register('title')} placeholder="Opening keynote" autoComplete="off" />
          </Field>
          <Field id="session-starts_at" label="Start (required)" error={errors.starts_at?.message} wide>
            <input {...fieldProps('starts_at')} {...register('starts_at')} type="datetime-local" />
          </Field>
          <Field id="session-ends_at" label="End (required)" error={errors.ends_at?.message} wide>
            <input {...fieldProps('ends_at')} {...register('ends_at')} type="datetime-local" min={startsAt || undefined} />
          </Field>
          <Field id="session-block_type" label="Session type">
            <select {...fieldProps('block_type')} {...register('block_type')}>
              {BLOCK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {BLOCK_TYPE_LABELS[t] ?? t}
                </option>
              ))}
            </select>
          </Field>
          <Field id="session-location" label="Location">
            <input {...fieldProps('location')} {...register('location')} placeholder="Main hall" />
          </Field>
          <Field id="session-description" label="Description" wide>
            <textarea
              {...fieldProps('description')}
              {...register('description')}
              className={`${fieldProps('description').className} h-20 resize-y`}
              placeholder="Session description…"
              data-gramm="false"
              data-gramm_editor="false"
              data-enable-grammarly="false"
            />
          </Field>
        </div>

        <fieldset className="border-t border-outline-variant mt-4 pt-3 min-w-0">
          <legend className="text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wide mb-2">Session format</legend>
          <div className="grid grid-cols-1 gap-2">
            {(
              [
                { value: false, icon: 'groups', label: 'Regular session', hint: 'Everyone attends together.' },
                { value: true, icon: 'meeting_room', label: 'Breakout session', hint: 'Splits into parallel rooms; each attendee goes to one.' },
              ] as const
            ).map((opt) => (
              <label
                key={opt.label}
                className={`flex items-start gap-2 rounded-ui-md border p-3 cursor-pointer transition ${
                  isBreakout === opt.value ? 'border-primary/40 bg-primary/5' : 'border-outline-variant hover:border-primary/30'
                }`}
              >
                <input
                  type="radio"
                  name="session-format"
                  className="mt-1"
                  checked={isBreakout === opt.value}
                  onChange={() => void handleFormatChange(opt.value)}
                />
                <span className="material-symbols-outlined text-[20px] text-on-surface-variant mt-0.5" aria-hidden="true">
                  {opt.icon}
                </span>
                <span>
                  <span className="block text-sm font-medium text-on-surface">{opt.label}</span>
                  <span className="block text-xs text-on-surface-variant">{opt.hint}</span>
                </span>
              </label>
            ))}
          </div>
          {isBreakout && (
            <div className="mt-3">
              <p className="text-sm text-on-surface">
                {BREAKOUT_MODE_LABELS[mode]?.label}
                <span className="block text-xs text-on-surface-variant">{BREAKOUT_MODE_LABELS[mode]?.hint}</span>
              </p>
              {rooms.length === 0 ? (
                <p className="text-sm text-on-surface-variant mt-2">No rooms yet.</p>
              ) : (
                <ul className="mt-2 divide-y divide-outline-variant/60 rounded-ui-md border border-outline-variant">
                  {rooms.map((r, i) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                      <span className="min-w-0 truncate text-on-surface">{r.name.trim() || `Room ${i + 1}`}</span>
                      <span className="flex-shrink-0 text-xs text-on-surface-variant tabular-nums">
                        {r.isNew ? 'New' : `${headcounts[r.id] ?? 0} in room`}
                        {r.capacity ? ` · ${r.capacity} seats` : ' · no limit'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2 mt-3">
                <button type="button" className="btn-secondary text-sm" onClick={() => setRoomsOpen(true)}>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    edit
                  </span>{' '}
                  Edit rooms
                </button>
              </div>
            </div>
          )}
        </fieldset>

        {linksLoaded ? (
          <SpeakersPanel
            facilitators={speakers}
            speakers={links}
            onAdd={(facilitatorId, speakerType) =>
              setLinks((prev) => [...prev, { key: crypto.randomUUID(), dbId: null, facilitator_id: facilitatorId, speaker_type: speakerType }])
            }
            onRemove={(key) => setLinks((prev) => prev.filter((s) => s.key !== key))}
            onMove={(key, direction) => setLinks((prev) => moveItem(prev, prev.findIndex((s) => s.key === key), direction))}
            onChangeType={(key, speakerType) =>
              setLinks((prev) => prev.map((s) => (s.key === key ? { ...s, speaker_type: speakerType } : s)))
            }
          />
        ) : (
          <div className="border-t border-outline-variant mt-4 pt-3" aria-busy="true">
            <p className="text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wide mb-2">Speakers</p>
            <div className="h-10 rounded-ui-md bg-surface-container-low animate-pulse" />
          </div>
        )}

        <details
          className="border-t border-outline-variant mt-4 pt-3 group"
          open={moreOpen}
          onToggle={(e) => setMoreOpen((e.target as HTMLDetailsElement).open)}
        >
          <summary className="cursor-pointer select-none text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wide flex items-center gap-1">
            <span className="material-symbols-outlined text-[18px] transition-transform group-open:rotate-90" aria-hidden="true">
              chevron_right
            </span>
            More options
            <span className="normal-case tracking-normal font-normal text-xs text-on-surface-variant/80 ml-1">Audience, accent colour</span>
          </summary>
          <div className="grid grid-cols-1 gap-y-3 mt-3">
            <Field id="session-audience" label="Audience" hint="Shown as a pill on the session in the attendee app.">
              <input {...fieldProps('audience')} {...register('audience')} placeholder="everyone" />
            </Field>
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <Field id="session-accent_color" label="Accent colour" hint="Leave empty to use the session type’s colour.">
                  <input {...fieldProps('accent_color')} {...register('accent_color')} className={`${fieldProps('accent_color').className} font-mono`} placeholder="#3B82F6" />
                </Field>
              </div>
              <input
                type="color"
                aria-label="Pick accent colour"
                value={accent || '#3B82F6'}
                onChange={(e) => setValue('accent_color', e.target.value, { shouldDirty: true })}
                className="mt-6 w-9 h-9 rounded-ui-md cursor-pointer border border-outline-variant p-0.5"
              />
            </div>
          </div>
        </details>
      </fieldset>

      {canManageBreakouts && session && savedRoomCount > 0 && (
        <div className="mt-4">
          <button type="button" className="btn-secondary text-sm" onClick={() => onManagePeople(session)}>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              group
            </span>{' '}
            Manage people in these rooms
          </button>
        </div>
      )}

      {canEdit && (
        <div className="sticky -bottom-4 -mx-4 -mb-4 mt-6 px-4 py-3 bg-surface-container-lowest border-t border-outline-variant flex flex-wrap items-center gap-2">
          <button type="submit" className="btn-primary" disabled={busy}>
            {saving ? 'Saving…' : isNew && currentId === null ? 'Add session' : 'Save changes'}
          </button>
          {isNew && (
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => void onSaveAndAdd()}>
              Save and add another
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          {session && (
            <button
              type="button"
              onClick={onDelete}
              disabled={busy}
              className="ml-auto h-control px-3 rounded-ui-md text-sm font-medium text-error hover:bg-error/5"
            >
              {deleting ? 'Deleting…' : 'Delete'}
            </button>
          )}
        </div>
      )}

      <RoomsDialog
        open={roomsOpen}
        rooms={rooms}
        mode={mode}
        speakers={speakers}
        headcounts={headcounts}
        assignedTotal={assignedTotal}
        onCancel={() => setRoomsOpen(false)}
        onDone={(r, m) => {
          setRooms(r);
          setMode(m);
          setRoomsOpen(false);
        }}
      />
    </form>
  );
}
