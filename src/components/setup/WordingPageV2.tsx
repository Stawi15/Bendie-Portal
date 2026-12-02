'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useEvent } from '@/contexts/EventContext';
import { useAuth } from '@/contexts/AuthContext';
import { useDirtyGuard } from '@/components/form/DirtyGuard';
import { Field } from '@/components/form/Field';
import { DataTable } from '@/components/data/DataTable';
import { useWorkspaceProducts } from '@/components/shell/WorkspaceProducts';
import { friendlyError } from '@/lib/userFacingError';
import { getSectionMeta } from '@/lib/eventSectionMeta';
import type { EventRow } from '@/lib/eventColumns';
import { READ_ONLY_NOTE, canEditEventSettings } from '@/lib/setup/eventRights';
import { FALLBACK_HINT, WORDING_FIELDS, sameForm, wordingFormFrom, wordingPayload, wordingSample, type WordingField, type WordingForm } from '@/lib/setup/appearance';

/*
 * Feature 039 — Wording (Studio 2.0): what the app calls speakers, with a sample of how
 * it reads, and the feedback form link. Writes only these columns (the hero pills moved
 * to App appearance).
 */

const SECTION = 'bg-surface-container-lowest border border-outline-variant rounded-ui-lg p-4 sm:p-5';

export function WordingPageV2() {
  const { eventId } = useParams<{ eventId: string }>();
  const { patchCurrentEvent } = useEvent();
  const ws = useWorkspaceProducts();
  const { isGlobalAdmin, loading: authLoading } = useAuth();
  const [form, setForm] = useState<WordingForm | null>(null);
  const [saved, setSaved] = useState<WordingForm | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [urlError, setUrlError] = useState<string | undefined>();
  const [canEdit, setCanEdit] = useState<boolean | null>(null);

  useEffect(() => {
    if (!eventId) return;
    const c = new AbortController();
    supabase
      .from('events')
      .select(`id, ${WORDING_FIELDS.join(', ')}`)
      .eq('id', eventId)
      .abortSignal(c.signal)
      .single()
      .then(({ data, error }) => {
        if (c.signal.aborted) return;
        if (error || !data) return setLoadState('error');
        const f = wordingFormFrom(data as unknown as Record<string, unknown>);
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

  const dirty = !!form && !!saved && !sameForm(form, saved);
  useDirtyGuard(dirty);
  const set = (key: WordingField, value: string) => {
    setJustSaved(false);
    if (key === 'feedback_form_url') setUrlError(undefined);
    setForm((f) => (f ? { ...f, [key]: value } : f));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !dirty) return;
    const url = form.feedback_form_url.trim();
    if (url && !/^https?:\/\/\S+$/i.test(url)) {
      setUrlError('Enter a full link starting with https://');
      document.getElementById('wd-feedback')?.focus();
      return;
    }
    setSaving(true);
    const payload = wordingPayload(form);
    const { data, error } = await supabase.from('events').update(payload).eq('id', eventId).select('id');
    setSaving(false);
    if (error) return void toast.error(friendlyError(error));
    if (!data || data.length === 0) return void toast.error('Only the event’s hosts, organisers or admins can change its wording.');
    toast.success('Wording saved');
    patchCurrentEvent(eventId, payload as Partial<EventRow>);
    setSaved(form);
    setJustSaved(true);
  };

  const header = (
    <div className="flex items-start gap-4 mb-4">
      <span className="w-10 h-10 rounded-ui-md bg-surface-container-low text-primary flex items-center justify-center flex-shrink-0" aria-hidden="true">
        <span className="material-symbols-outlined text-[22px]">sell</span>
      </span>
      <div className="min-w-0">
        <h1 className="font-headline-md text-headline-md text-on-surface">Wording</h1>
        <p className="text-body-sm font-body-sm text-on-surface-variant mt-1">What the attendee app calls things, and the feedback link.</p>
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
  if (loadState === 'loading' || !form)
    return (
      <div>
        {header}
        <DataTable.Loading />
      </div>
    );

  const sample = wordingSample(form);
  const speakersHref = (() => {
    const meta = getSectionMeta('facilitators');
    return meta && ws ? ws.sectionHref(meta) : `/portal/events/${eventId}/facilitators`;
  })();

  return (
    <form onSubmit={(e) => void save(e)} noValidate className="pb-4 max-w-3xl">
      {header}
      {readOnly && (
        <p className="mb-4 rounded-ui-md border border-status-info-border bg-status-info-bg px-3 py-2 text-sm text-status-info-fg flex items-start gap-2" role="status">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            lock
          </span>
          {READ_ONLY_NOTE}
        </p>
      )}
      <fieldset disabled={readOnly} className="min-w-0 space-y-4">
        <legend className="sr-only">Wording</legend>
        <section aria-labelledby="wd-speakers" className={SECTION}>
          <h2 id="wd-speakers" className="text-sm font-semibold text-on-surface">
            What the app calls speakers
          </h2>
          <p className="text-xs text-on-surface-variant mb-3">For example Coach, Mentor or Facilitator. Studio keeps calling them Speakers.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
            <Field id="wd-singular" label="One person" hint={FALLBACK_HINT.facilitator_label_singular}>
              <input id="wd-singular" className="input" value={form.facilitator_label_singular} onChange={(e) => set('facilitator_label_singular', e.target.value)} placeholder="Speaker" />
            </Field>
            <Field id="wd-plural" label="Several people" hint={FALLBACK_HINT.facilitator_label_plural}>
              <input id="wd-plural" className="input" value={form.facilitator_label_plural} onChange={(e) => set('facilitator_label_plural', e.target.value)} placeholder="Speakers" />
            </Field>
          </div>
          <div className="mt-4 rounded-ui-md bg-surface-container-low px-3 py-2 text-sm text-on-surface" aria-live="polite">
            <span className="text-xs font-medium text-on-surface-variant block mb-0.5">In the app</span>
            “{sample.plural}” in section titles and empty lists · “{sample.singular}” for one person
          </div>
        </section>

        <section aria-labelledby="wd-links" className={SECTION}>
          <h2 id="wd-links" className="text-sm font-semibold text-on-surface mb-3">
            Feedback
          </h2>
          <Field id="wd-feedback" label="Feedback form link" hint={FALLBACK_HINT.feedback_form_url} error={urlError}>
            <input
              id="wd-feedback"
              type="url"
              className={`input ${urlError ? 'border-error' : ''}`}
              value={form.feedback_form_url}
              onChange={(e) => set('feedback_form_url', e.target.value)}
              placeholder="https://forms.example.com/feedback"
              aria-invalid={!!urlError}
              aria-describedby={urlError ? 'wd-feedback-error' : undefined}
            />
          </Field>
        </section>
      </fieldset>

      {!readOnly && (
        <div className="sticky bottom-0 mt-6 px-4 py-3 bg-surface-container-lowest border border-outline-variant rounded-ui-lg shadow-elev-1 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-primary" disabled={saving || !dirty}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
          {dirty && (
            <button type="button" className="btn-secondary" disabled={saving} onClick={() => { setForm(saved); setUrlError(undefined); }}>
              Discard
            </button>
          )}
          <span className="text-sm text-on-surface-variant" role="status">
            {dirty ? (
              'Unsaved changes'
            ) : justSaved ? (
              <>
                Saved — next:{' '}
                <Link href={speakersHref} className="font-medium text-primary hover:underline">
                  Speakers
                </Link>
              </>
            ) : null}
          </span>
        </div>
      )}
    </form>
  );
}
