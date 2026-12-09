'use client';

import { SaveBar } from '@/components/form/SaveBar';
import { useRecordsChanged } from '@/lib/ai/useRecordsChanged';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useEvent } from '@/contexts/EventContext';
import { useAuth } from '@/contexts/AuthContext';
import { READ_ONLY_NOTE, canEditEventSettings } from '@/lib/setup/eventRights';
import { DeleteEventSection } from '@/components/bin/DeleteEventSection';
import { useDirtyGuard } from '@/components/form/DirtyGuard';
import { Field } from '@/components/form/Field';
import { DataTable } from '@/components/data/DataTable';
import { SectionHeader } from '@/components/portal/SectionHeader';
import { TimeZoneField } from '@/components/portal/TimeZoneField';
import { useWorkspaceProducts } from '@/components/shell/WorkspaceProducts';
import { friendlyError } from '@/lib/userFacingError';
import { getSectionMeta } from '@/lib/eventSectionMeta';
import type { EventRow } from '@/lib/eventColumns';
import { statusInfo } from '@/lib/setup/modulesVisibility';
import {
  AUDIENCE_PRESETS,
  EVENT_TYPE_OPTIONS,
  IN_HOUSE_EFFECT,
  INTERESTS_EFFECT,
  NETWORKING_OPTIONS,
  applyPreset,
  matchPreset,
  optionEffect,
  type AudiencePresetKey,
} from '@/lib/setup/audiencePresets';
import {
  TIME_ZONE_REJECTED_MESSAGE,
  detectTimeZone,
  isListedTimeZone,
  isTimeZoneConstraintError,
  isValidTimeZone,
  utcIsoToZonedLocal,
  zonedLocalToUtcIso,
} from '@/lib/eventTimeZone';

/*
 * Feature 038 — Event details (Studio 2.0). Today's Basics fields in three sections
 * (Event; When and where; Who's coming) with the §1f audience presets. Time-zone
 * behaviour is today's (Feature 024). It writes only its own fields: status, the app
 * menu and Chats belong to Modules & visibility, so the two pages never overwrite
 * each other.
 */

type Form = {
  name: string;
  slug: string;
  description: string;
  location: string;
  event_type: string;
  starts_at: string;
  ends_at: string;
  attendee_limit: string;
  networking_mode: string;
  interests_enabled: boolean;
  in_house: boolean;
  timezone: string;
};
type Errors = { name?: string; ends_at?: string; timezone?: string };

const COLUMNS =
  'id, name, slug, description, location, status, event_type, starts_at, ends_at, attendee_limit, networking_mode, interests_enabled, in_house, timezone, planner_provisioning_status';
const computerZone = () => detectTimeZone() ?? 'UTC';
const SECTION =
  'bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-4 sm:p-5';

export function EventDetailsPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const { patchCurrentEvent } = useEvent();
  const ws = useWorkspaceProducts();
  const [form, setForm] = useState<Form | null>(null);
  const [saved, setSaved] = useState<Form | null>(null);
  const [status, setStatus] = useState('draft');
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [preset, setPreset] = useState<AudiencePresetKey>('custom');
  // Feature 024: the zone the Start/End strings are written in, Planner note, zone changed this visit.
  const [displayZone, setDisplayZone] = useState<string>(computerZone);
  const [hasPlanner, setHasPlanner] = useState(false);
  const [zoneChanged, setZoneChanged] = useState(false);
  const [loadedZone, setLoadedZone] = useState('');
  const [reload, setReload] = useState(0);
  // Fix (038 review #2): show the page read-only to people the database won't let save.
  const { isGlobalAdmin, loading: authLoading } = useAuth();
  const [canEdit, setCanEdit] = useState<boolean | null>(null);
  useEffect(() => {
    if (!eventId || authLoading) return;
    let cancelled = false;
    void canEditEventSettings(supabase, eventId, isGlobalAdmin).then(
      (r) => !cancelled && setCanEdit(r)
    );
    return () => {
      cancelled = true;
    };
  }, [eventId, isGlobalAdmin, authLoading]);
  const readOnly = canEdit === false;

  useEffect(() => {
    if (!eventId) return;
    const controller = new AbortController();
    supabase
      .from('events')
      .select(COLUMNS)
      .eq('id', eventId)
      .abortSignal(controller.signal)
      .single()
      .then(({ data, error }) => {
        if (controller.signal.aborted) return;
        if (error || !data) return setLoadState('error');
        const zone = isValidTimeZone(data.timezone) ? data.timezone : computerZone();
        setLoadedZone(data.timezone ?? '');
        setDisplayZone(zone);
        setHasPlanner(
          !!data.planner_provisioning_status && data.planner_provisioning_status !== 'not_required'
        );
        setStatus(data.status ?? 'draft');
        const f: Form = {
          name: data.name ?? '',
          slug: data.slug ?? '',
          description: data.description ?? '',
          location: data.location ?? '',
          event_type: data.event_type ?? 'conference',
          starts_at: utcIsoToZonedLocal(data.starts_at, zone),
          ends_at: utcIsoToZonedLocal(data.ends_at, zone),
          attendee_limit: data.attendee_limit?.toString() ?? '',
          networking_mode: data.networking_mode ?? 'full',
          interests_enabled: data.interests_enabled ?? true,
          in_house: data.in_house ?? false,
          timezone: data.timezone ?? '',
        };
        setForm(f);
        setSaved(f);
        setPreset(matchPreset(f));
        setLoadState('ready');
      });
    return () => controller.abort();
  }, [eventId, reload]);

  const dirty = useMemo(
    () => !!form && !!saved && JSON.stringify(form) !== JSON.stringify(saved),
    [form, saved]
  );
  // 059: a Copilot proposal changed the description or location: reload, unless you have unsaved edits.
  useRecordsChanged('event_details', () => {
    if (!dirty) setReload((n) => n + 1);
  });
  useDirtyGuard(dirty);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setJustSaved(false);
    setForm((f) => (f ? { ...f, [key]: value } : f));
  };
  /** A field changed by hand: the preset follows what the values now match. */
  const setAudience = <K extends 'event_type' | 'networking_mode' | 'interests_enabled'>(
    key: K,
    value: Form[K]
  ) => {
    if (!form) return;
    const next = { ...form, [key]: value };
    set(key, value);
    setPreset(matchPreset(next));
  };
  const choosePreset = (key: AudiencePresetKey) => {
    setPreset(key);
    if (!form || key === 'custom') return;
    const a = applyPreset(key, form);
    setJustSaved(false);
    setForm({ ...form, ...a });
  };

  /** Feature 024 (FR-008): re-show Start/End in the new zone without moving the moments. */
  const changeTimeZone = (value: string) => {
    if (!form) return;
    setErrors((p) => ({ ...p, timezone: undefined }));
    setJustSaved(false);
    const nextZone =
      value === ''
        ? computerZone()
        : isListedTimeZone(value) || (value === loadedZone && isValidTimeZone(value))
          ? value
          : null;
    if (!nextZone || nextZone === displayZone) return setForm({ ...form, timezone: value });
    const convert = (local: string) => {
      const iso = local ? zonedLocalToUtcIso(local, displayZone) : null;
      return iso ? utcIsoToZonedLocal(iso, nextZone) : local;
    };
    setForm({
      ...form,
      timezone: value,
      starts_at: convert(form.starts_at),
      ends_at: convert(form.ends_at),
    });
    setDisplayZone(nextZone);
    if (form.starts_at || form.ends_at) setZoneChanged(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const errs: Errors = {};
    if (!form.name.trim()) errs.name = 'Your event needs a name.';
    if (form.starts_at && form.ends_at && form.ends_at < form.starts_at)
      errs.ends_at = 'The end is before the start. Choose the same time or later.';
    if (form.timezone && form.timezone !== loadedZone && !isListedTimeZone(form.timezone))
      errs.timezone = 'Choose a time zone from the list.';
    setErrors(errs);
    if (errs.name || errs.ends_at || errs.timezone) {
      document
        .getElementById(errs.name ? 'ed-name' : errs.timezone ? 'ed-timezone' : 'ed-end')
        ?.focus();
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name,
      slug: form.slug || null,
      description: form.description || null,
      location: form.location || null,
      event_type: form.event_type,
      starts_at: form.starts_at ? zonedLocalToUtcIso(form.starts_at, displayZone) : null,
      ends_at: form.ends_at ? zonedLocalToUtcIso(form.ends_at, displayZone) : null,
      attendee_limit: form.attendee_limit ? parseInt(form.attendee_limit) : null,
      networking_mode: form.networking_mode,
      interests_enabled: form.interests_enabled,
      in_house: form.in_house,
      timezone: form.timezone || null,
    };
    const { data, error } = await supabase
      .from('events')
      .update(payload)
      .eq('id', eventId)
      .select('id');
    setSaving(false);
    if (error) {
      if (isTimeZoneConstraintError(error))
        setErrors((p) => ({ ...p, timezone: TIME_ZONE_REJECTED_MESSAGE }));
      return void toast.error(
        isTimeZoneConstraintError(error) ? TIME_ZONE_REJECTED_MESSAGE : friendlyError(error)
      );
    }
    if (!data || data.length === 0)
      return void toast.error(
        'Only the event’s hosts, organisers or admins can change its details.'
      );
    toast.success('Event details saved');
    patchCurrentEvent(eventId, payload as Partial<EventRow>);
    setLoadedZone(form.timezone);
    setZoneChanged(false);
    setSaved(form);
    setJustSaved(true);
  };

  const href = (key: string) => {
    const meta = getSectionMeta(key);
    return meta && ws ? ws.sectionHref(meta) : `/portal/events/${eventId}/${key}`;
  };
  const header = (
    <div className="mb-4">
      <SectionHeader sectionKey="basics" title="Event details" desc="Name, dates and place, and who’s coming." />
    </div>
  );

  if (loadState === 'error')
    return (
      <div>
        {header}
        <DataTable.Error
          title="We couldn’t load this event."
          onRetry={() => {
            setLoadState('loading');
            setReload((n) => n + 1);
          }}
        />
      </div>
    );
  if (loadState === 'loading' || !form)
    return (
      <div>
        {header}
        <DataTable.Loading />
      </div>
    );

  const zoneLabel = form.timezone ? displayZone : 'your computer’s time zone';
  const st = statusInfo(status);

  return (
    <>
    <form onSubmit={(e) => void save(e)} noValidate className="pb-4">
      {header}
      {readOnly && (
        <p
          className="mb-4 rounded-ui-md border border-status-info-border bg-status-info-bg px-3 py-2 text-sm text-status-info-fg flex items-start gap-2"
          role="status"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            lock
          </span>
          {READ_ONLY_NOTE}
        </p>
      )}
      <fieldset disabled={readOnly} className="min-w-0">
        <legend className="sr-only">Event details</legend>

        <section aria-labelledby="ed-event" className={SECTION}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 id="ed-event" className="text-sm font-semibold text-on-surface">
              Event
            </h2>
            <p className="text-xs text-on-surface-variant">
              Status: <span className="font-medium text-on-surface">{st.label}</span> ·{' '}
              <Link
                href={`/portal/events/${eventId}/modules`}
                className="font-medium text-primary hover:underline"
              >
                Change in Modules & visibility
              </Link>
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
            <Field id="ed-name" label="Event name" error={errors.name} wide>
              <input
                id="ed-name"
                className={`input ${errors.name ? 'border-error' : ''}`}
                value={form.name}
                onChange={(e) => {
                  set('name', e.target.value);
                  if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
                }}
                placeholder="Annual Tech Summit 2026"
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? 'ed-name-error' : undefined}
              />
            </Field>
            <Field
              id="ed-slug"
              label="Address name (slug)"
              hint="Used in links. Letters, numbers and dashes."
            >
              <input
                id="ed-slug"
                className="input"
                value={form.slug}
                onChange={(e) => set('slug', e.target.value)}
                placeholder="tech-summit-2026"
              />
            </Field>
            <Field id="ed-limit" label="Attendee limit" hint="Leave empty for no limit.">
              <input
                id="ed-limit"
                type="number"
                min={0}
                className="input"
                value={form.attendee_limit}
                onChange={(e) => set('attendee_limit', e.target.value)}
                placeholder="500"
              />
            </Field>
            <Field id="ed-description" label="Description" wide>
              <textarea
                id="ed-description"
                className="input h-24 resize-none"
                value={form.description}
                onChange={(e) => set('description', e.target.value)}
                placeholder="Describe this event…"
                data-gramm="false"
                data-gramm_editor="false"
                data-enable-grammarly="false"
              />
            </Field>
          </div>
        </section>

        <section aria-labelledby="ed-when" className={`${SECTION} mt-4`}>
          <h2 id="ed-when" className="text-sm font-semibold text-on-surface mb-3">
            When and where
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
            <Field id="ed-location" label="Location">
              <input
                id="ed-location"
                className="input"
                value={form.location}
                onChange={(e) => set('location', e.target.value)}
                placeholder="Cape Town International Convention Centre"
              />
            </Field>
            <div>
              <TimeZoneField
                id="ed-timezone"
                label="Time zone"
                value={form.timezone}
                onChange={changeTimeZone}
                error={errors.timezone}
                hint={
                  zoneChanged
                    ? 'Check the start and end times after changing the time zone.'
                    : hasPlanner
                      ? 'Start and end are in this time zone. Bendie Planner keeps its own time zone, set in the Planner app.'
                      : 'Start and end are in this time zone. It also sets when attendees get reminders.'
                }
              />
            </div>
            {!form.timezone && (
              <div
                className="sm:col-span-2 rounded-ui-md border border-status-warning-border bg-status-warning-bg p-3 text-xs text-status-warning-fg flex gap-2"
                role="status"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  notifications_off
                </span>
                <span>
                  <span className="font-semibold">Attendee reminders are off for this event.</span>{' '}
                  Countdowns, nudges, the evening recap and the wrap-up message only go out once the
                  event has a time zone. Until then, start and end are shown in your computer’s time
                  zone.
                </span>
              </div>
            )}
            <Field id="ed-start" label={`Starts · ${zoneLabel}`}>
              <input
                id="ed-start"
                type="datetime-local"
                className="input"
                value={form.starts_at}
                onChange={(e) => set('starts_at', e.target.value)}
              />
            </Field>
            <Field id="ed-end" label={`Ends · ${zoneLabel}`} error={errors.ends_at}>
              <input
                id="ed-end"
                type="datetime-local"
                className={`input ${errors.ends_at ? 'border-error' : ''}`}
                value={form.ends_at}
                min={form.starts_at || undefined}
                onChange={(e) => {
                  set('ends_at', e.target.value);
                  if (errors.ends_at) setErrors((p) => ({ ...p, ends_at: undefined }));
                }}
                aria-invalid={!!errors.ends_at}
                aria-describedby={errors.ends_at ? 'ed-end-error' : undefined}
              />
            </Field>
          </div>
        </section>

        <section aria-labelledby="ed-who" className={`${SECTION} mt-4`}>
          <h2 id="ed-who" className="text-sm font-semibold text-on-surface">
            Who’s coming?
          </h2>
          <p className="text-xs text-on-surface-variant mb-3">
            Pick the closest match. It sets the event type, networking and interests together; you
            can still adjust each one below.
          </p>
          <div
            role="radiogroup"
            aria-labelledby="ed-who"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2"
          >
            {AUDIENCE_PRESETS.map((p) => {
              const on = preset === p.key;
              return (
                <label
                  key={p.key}
                  className={`flex gap-2 p-3 rounded-ui-md border cursor-pointer ${on ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'border-outline-variant hover:bg-surface-container-low'}`}
                >
                  <input
                    type="radio"
                    name="audience"
                    className="mt-0.5 h-4 w-4 accent-primary"
                    checked={on}
                    onChange={() => choosePreset(p.key)}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-on-surface">{p.label}</span>
                    <span className="block text-xs text-on-surface-variant">{p.when}</span>
                  </span>
                </label>
              );
            })}
          </div>

          <div className="mt-4 pt-4 border-t border-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
            <Field
              id="ed-type"
              label="Event type"
              hint={optionEffect(EVENT_TYPE_OPTIONS, form.event_type)}
            >
              <select
                id="ed-type"
                className="input"
                value={form.event_type}
                onChange={(e) => setAudience('event_type', e.target.value)}
              >
                {EVENT_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              id="ed-networking"
              label="Networking in the app"
              hint={optionEffect(NETWORKING_OPTIONS, form.networking_mode)}
            >
              <select
                id="ed-networking"
                className="input"
                value={form.networking_mode}
                onChange={(e) => setAudience('networking_mode', e.target.value)}
              >
                {NETWORKING_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <CheckRow
              id="ed-interests"
              label="Ask attendees about their interests"
              checked={form.interests_enabled}
              onChange={(v) => setAudience('interests_enabled', v)}
              effect={form.interests_enabled ? INTERESTS_EFFECT.on : INTERESTS_EFFECT.off}
            />
            <CheckRow
              id="ed-inhouse"
              label="In-house event (one organisation)"
              checked={form.in_house}
              onChange={(v) => set('in_house', v)}
              effect={form.in_house ? IN_HOUSE_EFFECT.on : IN_HOUSE_EFFECT.off}
            />
          </div>
        </section>
      </fieldset>

      {!readOnly && (
        <SaveBar className="mt-6 -mx-1">
          <button type="submit" className="btn-primary" disabled={saving || !dirty}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
          {dirty && (
            <button
              type="button"
              className="btn-secondary"
              disabled={saving}
              onClick={() => {
                setForm(saved);
                if (saved) setPreset(matchPreset(saved));
                setErrors({});
              }}
            >
              Discard
            </button>
          )}
          <span className="text-sm text-on-surface-variant" role="status">
            {dirty ? (
              'Unsaved changes'
            ) : justSaved ? (
              <>
                Saved — next:{' '}
                <Link href={href('hero')} className="font-medium text-primary hover:underline">
                  App appearance
                </Link>
              </>
            ) : null}
          </span>
        </SaveBar>
      )}
    </form>
    {/* Feature 066: delete (to the bin), for the organisation's admins and platform admins. */}
    <DeleteEventSection eventId={eventId} />
    </>
  );
}

function CheckRow({
  id,
  label,
  checked,
  onChange,
  effect,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  effect: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="flex items-center gap-2 cursor-pointer min-h-[2.5rem]">
        <input
          id={id}
          type="checkbox"
          className="h-4 w-4 accent-primary"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-describedby={`${id}-effect`}
        />
        <span className="text-sm font-medium text-on-surface">{label}</span>
      </label>
      <p id={`${id}-effect`} className="hint">
        {effect}
      </p>
    </div>
  );
}
