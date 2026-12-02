'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useEvent } from '@/contexts/EventContext';
import { useAuth } from '@/contexts/AuthContext';
import { useDirtyGuard } from '@/components/form/DirtyGuard';
import { Field } from '@/components/form/Field';
import { DataTable } from '@/components/data/DataTable';
import { AssetPickerModal } from '@/components/portal/AssetPickerModal';
import { EventThemePreview, type PreviewScreen } from '@/components/portal/EventThemePreview';
import { ThemeDesignerModal } from '@/components/portal/ThemeDesignerModal';
import { useWorkspaceProducts } from '@/components/shell/WorkspaceProducts';
import { friendlyError } from '@/lib/userFacingError';
import { getSectionMeta } from '@/lib/eventSectionMeta';
import type { EventRow } from '@/lib/eventColumns';
import { THEME_FIELDS, THEME_FIELD_KEYS, effectiveTheme, type EventTheme, type ThemeFieldKey } from '@/lib/eventTheme';
import { READ_ONLY_NOTE, canEditEventSettings } from '@/lib/setup/eventRights';
import {
  APPEARANCE_FIELDS,
  FALLBACK_HINT,
  appearanceFormFrom,
  appearancePayload,
  previewHero,
  sameForm,
  type AppearanceField,
  type AppearanceForm,
} from '@/lib/setup/appearance';

/*
 * Feature 039 — App appearance (Studio 2.0): the home screen, colours and other images
 * in one page, with the phone preview updating as you type. Text and images save from
 * the save bar; colours keep today's designer, which saves on Apply. `/theme` renders
 * this page too and scrolls to Colours.
 */

const COLUMNS = `id, name, description, organization_id, theme_primary, theme_secondary, theme_tertiary, ${APPEARANCE_FIELDS.join(', ')}`;
const SECTION = 'bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-4 sm:p-5';
type SavedTheme = Record<ThemeFieldKey, string | null>;

export function AppAppearancePageV2({ focus }: { focus?: 'colours' }) {
  const { eventId } = useParams<{ eventId: string }>();
  const { patchCurrentEvent } = useEvent();
  const ws = useWorkspaceProducts();
  const { isGlobalAdmin, loading: authLoading } = useAuth();
  const [event, setEvent] = useState<{ name: string; description: string; organizationId: string | null } | null>(null);
  const [form, setForm] = useState<AppearanceForm | null>(null);
  const [saved, setSaved] = useState<AppearanceForm | null>(null);
  const [theme, setTheme] = useState<SavedTheme>({ theme_primary: null, theme_secondary: null, theme_tertiary: null });
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [screen, setScreen] = useState<PreviewScreen>('home');
  const [picker, setPicker] = useState<AppearanceField | null>(null);
  const [designerOpen, setDesignerOpen] = useState(false);
  const [canEdit, setCanEdit] = useState<boolean | null>(null);
  const coloursRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!eventId) return;
    const c = new AbortController();
    supabase
      .from('events')
      .select(COLUMNS)
      .eq('id', eventId)
      .abortSignal(c.signal)
      .single()
      .then(({ data, error }) => {
        if (c.signal.aborted) return;
        if (error || !data) return setLoadState('error');
        const row = data as unknown as Record<string, unknown>;
        const f = appearanceFormFrom(row);
        setEvent({ name: (row.name as string) ?? '', description: (row.description as string) ?? '', organizationId: (row.organization_id as string) ?? null });
        setTheme({ theme_primary: (row.theme_primary as string) ?? null, theme_secondary: (row.theme_secondary as string) ?? null, theme_tertiary: (row.theme_tertiary as string) ?? null });
        setForm(f);
        setSaved(f);
        setLoadState('ready');
      });
    return () => c.abort();
  }, [eventId, reload]);

  useEffect(() => {
    if (!eventId || authLoading) return;
    let cancelled = false;
    void canEditEventSettings(supabase, eventId, isGlobalAdmin).then((r) => !cancelled && setCanEdit(r));
    return () => {
      cancelled = true;
    };
  }, [eventId, isGlobalAdmin, authLoading]);
  const readOnly = canEdit === false;

  // Opened from the old Theme Colours address: bring the colours into view.
  useEffect(() => {
    if (focus === 'colours' && loadState === 'ready') coloursRef.current?.scrollIntoView({ block: 'start' });
  }, [focus, loadState]);

  const dirty = !!form && !!saved && !sameForm(form, saved);
  useDirtyGuard(dirty);
  const hero = useMemo(() => (form && event ? previewHero(form, event) : null), [form, event]);

  const set = (key: AppearanceField, value: string) => {
    setJustSaved(false);
    setForm((f) => (f ? { ...f, [key]: value } : f));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !dirty) return;
    setSaving(true);
    const payload = appearancePayload(form);
    const { data, error } = await supabase.from('events').update(payload).eq('id', eventId).select('id');
    setSaving(false);
    if (error) return void toast.error(friendlyError(error));
    if (!data || data.length === 0) return void toast.error('Only the event’s hosts, organisers or admins can change how the app looks.');
    toast.success('App appearance saved');
    patchCurrentEvent(eventId, payload as Partial<EventRow>);
    setSaved(form);
    setJustSaved(true);
  };

  // Colours: today's designer and save path (one update, on Apply).
  const applyTheme = async (next: EventTheme): Promise<string | null> => {
    const { data, error } = await supabase.from('events').update(next).eq('id', eventId).select('id');
    if (error) return friendlyError(error, 'We couldn’t save the colours. Try again.');
    if (!data || data.length === 0) return 'Only the event’s hosts, organisers or admins can change the colours.';
    setTheme(next);
    patchCurrentEvent(eventId, next);
    toast.success('Colours applied');
    return null;
  };

  const header = (
    <div className="flex items-start gap-4 mb-4">
      <span className="w-10 h-10 rounded-ui-md bg-surface-container-low text-primary flex items-center justify-center flex-shrink-0" aria-hidden="true">
        <span className="material-symbols-outlined text-[22px]">smartphone</span>
      </span>
      <div className="min-w-0">
        <h1 className="font-headline-md text-headline-md text-on-surface">App appearance</h1>
        <p className="text-body-sm font-body-sm text-on-surface-variant mt-1">How the event looks in the attendee app: the home screen, colours and images.</p>
      </div>
    </div>
  );

  if (loadState === 'error')
    return (
      <div>
        {header}
        <DataTable.Error title="We couldn’t load this event." onRetry={() => { setLoadState('loading'); setReload((n) => n + 1); }} />
      </div>
    );
  if (loadState === 'loading' || !form || !event || !hero)
    return (
      <div>
        {header}
        <DataTable.Loading />
      </div>
    );

  const current = effectiveTheme(theme);
  const hasCustomTheme = THEME_FIELD_KEYS.some((k) => theme[k]);
  const text = (key: AppearanceField, label: string, placeholder: string, multiline = false, wide = multiline) => (
    <Field id={`aa-${key}`} label={label} hint={FALLBACK_HINT[key]} wide={wide}>
      {multiline ? (
        <textarea id={`aa-${key}`} className="input h-20 resize-none" value={form[key]} onChange={(e) => set(key, e.target.value)} placeholder={placeholder} data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false" />
      ) : (
        <input id={`aa-${key}`} className="input" value={form[key]} onChange={(e) => set(key, e.target.value)} placeholder={placeholder} />
      )}
    </Field>
  );
  const image = (key: AppearanceField, label: string, wide = false) => (
    <Field id={`aa-${key}`} label={label} hint={FALLBACK_HINT[key]} wide={wide}>
      <div className="flex gap-2">
        <input id={`aa-${key}`} className="input flex-1 min-w-0" value={form[key]} onChange={(e) => set(key, e.target.value)} placeholder="https://…" />
        {event.organizationId && !readOnly && (
          <button type="button" className="btn-secondary flex-shrink-0" onClick={() => setPicker(key)}>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              photo_library
            </span>
            <span className="sr-only sm:not-sr-only">Choose</span>
            <span className="sr-only"> {label}</span>
          </button>
        )}
      </div>
      {form[key].trim() && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={form[key]} alt="" className="mt-2 h-24 w-full rounded-ui-md object-cover bg-surface-container-low border border-outline-variant" onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} />
      )}
    </Field>
  );

  return (
    <div className="pb-4">
      {header}
      {readOnly && (
        <p className="mb-4 rounded-ui-md border border-status-info-border bg-status-info-bg px-3 py-2 text-sm text-status-info-fg flex items-start gap-2" role="status">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            lock
          </span>
          {READ_ONLY_NOTE}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] gap-6 items-start">
        <form id="aa-form" onSubmit={(e) => void save(e)} noValidate className="min-w-0 space-y-4">
          <fieldset disabled={readOnly} className="min-w-0 space-y-4">
            <legend className="sr-only">App appearance</legend>
            <section aria-labelledby="aa-home" className={SECTION}>
              <h2 id="aa-home" className="text-sm font-semibold text-on-surface mb-3">
                Home screen
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
                {text('hero_title', 'Headline', event.name || 'Welcome to Tech Summit 2026', false, true)}
                {text('hero_description', 'Description', 'Three days of insights, innovation and connection.', true)}
                {image('hero_image_url', 'Main image', true)}
                {text('category_label', 'Category pill', 'Event')}
                <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
                  {text('theme_label', 'Theme pill', 'Energy')}
                  <Field id="aa-theme_icon" label="Icon">
                    <input id="aa-theme_icon" className="input text-center" value={form.theme_icon} onChange={(e) => set('theme_icon', e.target.value)} placeholder="🚀" aria-describedby="aa-theme_icon-hint" />
                  </Field>
                </div>
                <p id="aa-theme_icon-hint" className="hint sm:col-span-2 -mt-2">
                  {FALLBACK_HINT.theme_icon}
                </p>
              </div>
            </section>
          </fieldset>

          <section ref={coloursRef} aria-labelledby="aa-colours" className={`${SECTION} scroll-mt-4`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="aa-colours" className="text-sm font-semibold text-on-surface">
                  Colours
                </h2>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  {hasCustomTheme ? 'Your event’s colours.' : 'Using the standard Bendie colours.'} Colours save when you apply them in the designer.
                </p>
              </div>
              {!readOnly && (
                <button type="button" className="btn-secondary" onClick={() => setDesignerOpen(true)}>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    palette
                  </span>
                  {hasCustomTheme ? 'Customise colours' : 'Choose colours'}
                </button>
              )}
            </div>
            <ul className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {THEME_FIELD_KEYS.map((k) => (
                <li key={k} className="flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 rounded-full border border-outline-variant flex-shrink-0" style={{ backgroundColor: current[k] }} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-on-surface truncate">{THEME_FIELDS[k].name}</span>
                    <span className="block text-xs text-on-surface-variant font-mono">
                      {current[k]}
                      {!theme[k] && <span className="font-sans"> (default)</span>}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <fieldset disabled={readOnly} className="min-w-0">
            <legend className="sr-only">Other images</legend>
            <section aria-labelledby="aa-images" className={SECTION}>
              <h2 id="aa-images" className="text-sm font-semibold text-on-surface mb-3">
                Other images
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
                {image('image_url', 'Event card image')}
                {image('profile_banner_image_url', 'Profile banner')}
                {image('gallery_background', 'Gallery background')}
                {text('gallery_external_url', 'Outside photo album link', 'https://photos.example.com/event')}
              </div>
            </section>
          </fieldset>

          {!readOnly && (
            <div className="sticky bottom-0 px-4 py-3 bg-surface-container-lowest border border-outline-variant rounded-ui-lg shadow-elev-1 flex flex-wrap items-center gap-3">
              <button type="submit" className="btn-primary" disabled={saving || !dirty}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
              {dirty && (
                <button type="button" className="btn-secondary" disabled={saving} onClick={() => setForm(saved)}>
                  Discard
                </button>
              )}
              <span className="text-sm text-on-surface-variant" role="status">
                {dirty ? (
                  'Unsaved changes. The preview already shows them.'
                ) : justSaved ? (
                  <>
                    Saved — next:{' '}
                    <Link href={href(ws, eventId, 'terminology')} className="font-medium text-primary hover:underline">
                      Wording
                    </Link>
                  </>
                ) : null}
              </span>
            </div>
          )}
        </form>

        <aside aria-label="Preview" className="lg:sticky lg:top-4 flex flex-col items-center gap-3">
          <div role="tablist" aria-label="Preview screen" className="inline-flex gap-1 p-1 rounded-ui-lg bg-surface-container-low">
            {(['home', 'agenda'] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={screen === s}
                onClick={() => setScreen(s)}
                className={`h-control px-3 rounded-ui-md text-sm font-medium ${screen === s ? 'bg-surface-container-lowest text-primary shadow-elev-1' : 'text-on-surface-variant hover:text-on-surface'}`}
              >
                {s === 'home' ? 'Home' : 'Agenda'}
              </button>
            ))}
          </div>
          <EventThemePreview theme={current} eventName={hero.title} screen={screen} hero={hero} />
          <p className="text-xs text-on-surface-variant max-w-[16rem] text-center">A close picture of the attendee app. Content apart from your event’s is sample text.</p>
        </aside>
      </div>

      {designerOpen && <ThemeDesignerModal initialTheme={current} eventName={hero.title} onClose={() => setDesignerOpen(false)} onApply={applyTheme} />}
      {event.organizationId && picker && (
        <AssetPickerModal open organizationId={event.organizationId} onClose={() => setPicker(null)} onSelect={(url) => set(picker, url)} />
      )}
    </div>
  );
}

function href(ws: ReturnType<typeof useWorkspaceProducts>, eventId: string, key: string) {
  const meta = getSectionMeta(key);
  return meta && ws ? ws.sectionHref(meta) : `/portal/events/${eventId}/${key}`;
}
