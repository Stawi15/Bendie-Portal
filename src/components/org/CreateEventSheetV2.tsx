'use client';

import { useEffect, useRef, useState } from 'react';
import { TimeZoneField } from '@/components/portal/TimeZoneField';
import { ModulePicker } from '@/components/portal/ModulePicker';
import { PRODUCT_OPTIONS, productsFor, type ProductChoice } from '@/lib/createEventOptions';
import { formatRelativeTime } from '@/lib/formatRelativeTime';
import { focusFirstIn, trapTab } from '@/components/shell/focusTrap';
import { useSheetBehaviour } from '@/components/shell/RightPanel';
import { optionalModuleKeysForProducts, type ModuleProduct } from '@/lib/eventModules';
import { useDocumentImportAvailable } from '@/lib/ai/useDocumentImport';
import { BriefMarker, BriefModules, BriefPanel, type BriefResult } from '@/components/org/BriefPanel';
import type { BriefKind, EventDraft } from '@/lib/ai/eventBrief';

/*
 * Feature 048b — "+ New event" in Studio 2.0 (doc 19 J1): one sheet with three fields
 * (name; dates and time zone; products when the organisation has both). Location and modules are
 * optional and collapsed; unopened modules mean "every module shown" (today's "Skip for now"),
 * so readiness adapts later. All state and the create call are CreateEventModal's (drafts on
 * this device, entitlements, idempotency, read-back); this is only its Studio 2.0 view. Focus and
 * Escape come from useSheetBehaviour, shared with the shell's side panel.
 */

type Form = { name: string; location: string; starts_at: string; ends_at: string; timezone: string };

export type CreateEventSheetModel = {
  form: Form;
  setField: (field: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => void;
  setTimeZone: (value: string) => void;
  fieldErrors: { name?: string; ends_at?: string; timezone?: string };
  noEntitlement: boolean;
  entitlementLoading: boolean;
  bothEntitled: boolean;
  productChoice: ProductChoice | null;
  setProductChoice: (c: ProductChoice) => void;
  products: ModuleProduct[];
  modules: string[];
  setModules: (keys: string[]) => void;
  pendingDraft: { name: string; savedAt: number | null } | null;
  handleContinueDraft: () => void;
  handleDiscard: () => void;
  isDirty: boolean;
  userId: string | null;
  lastLocalSave: number | null;
  saving: boolean;
  canSubmit: boolean;
  handleSave: (opts?: { modulesSkipped?: boolean }) => Promise<void>;
  handleClose: () => void;
  /** Feature 056: fill the form from a brief, and keep the brief for the new event. */
  organizationId: string;
  prefill: (values: { name?: string; starts_at?: string; ends_at?: string; timezone?: string; location?: string; product?: ProductChoice; modules?: string[] }) => void;
  setBrief: (brief: { text: string; documentName: string; counts: Record<BriefKind, number> } | null) => void;
};

export function CreateEventSheetV2({ m }: { m: CreateEventSheetModel }) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [modulesOpen, setModulesOpen] = useState(false);
  const [productError, setProductError] = useState(false);
  // Feature 056 — the brief box (Copilot on) and the last draft, for the markers under the fields.
  const briefAvailable = useDocumentImportAvailable(m.organizationId, true);
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const onBriefRead = (r: BriefResult) => {
    const d = r.draft;
    setDraft(d);
    const product = d.product.value ?? undefined;
    const chosen = product ?? m.productChoice ?? undefined;
    const keys = chosen ? optionalModuleKeysForProducts(productsFor(chosen)) : [];
    m.prefill({
      name: d.name.value ?? undefined,
      starts_at: d.startDate.value ?? undefined,
      ends_at: d.endDate.value ?? undefined,
      timezone: d.timeZone.value ?? undefined,
      location: d.location.value ?? undefined,
      product,
      modules: d.modules.map((x) => x.key).filter((k) => keys.includes(k)),
    });
    m.setBrief({ text: r.text, documentName: r.documentName, counts: d.counts });
    if (d.location.value) setMoreOpen(true);
  };

  // A continued draft with a location or chosen modules opens those sections.
  useEffect(() => {
    if (m.form.location || m.modules.length) setMoreOpen(true);
    if (m.modules.length) setModulesOpen(true);
  }, [m.form.location, m.modules.length]);

  // After "Continue" on a draft, the buttons that had focus are gone: start at the first field.
  const hadDraft = useRef(!!m.pendingDraft);
  useEffect(() => {
    if (hadDraft.current && !m.pendingDraft) focusFirstIn(sheetRef.current);
    hadDraft.current = !!m.pendingDraft;
  }, [m.pendingDraft]);

  // Show every problem at once: the product here, the fields from handleSave's own checks
  // (it sends nothing while a product is missing).
  const submit = () => {
    setProductError(m.bothEntitled && !m.productChoice);
    void m.handleSave({ modulesSkipped: !modulesOpen });
  };

  const close = () => {
    if (!m.saving) m.handleClose();
  };

  // 048b review: the same focus and Escape behaviour as the shell's side panel (useSheetBehaviour).
  useSheetBehaviour(true, sheetRef, close);

  return (
    <div className="fixed inset-0 z-50" role="presentation">
      <div className="absolute inset-0 bg-black/40" onClick={close} aria-hidden="true" />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ces-title"
        onKeyDown={(e) => trapTab(e, sheetRef.current)}
        className="absolute inset-y-0 right-0 w-full sm:w-[480px] flex flex-col bg-surface-container-lowest shadow-elev-3 motion-safe:animate-[shell-sheet-in_300ms_cubic-bezier(0.32,0.72,0,1)]"
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-outline-variant">
          <div className="min-w-0">
            <h2 id="ces-title" className="font-headline-sm text-headline-sm text-on-surface">
              New event
            </h2>
            <p className="text-body-sm font-body-sm text-on-surface-variant mt-0.5">Three things to start. You can change any of it later.</p>
          </div>
          <button
            type="button"
            onClick={close}
            disabled={m.saving}
            className="h-control w-9 -mr-2 inline-flex items-center justify-center rounded-ui-md text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
            aria-label={m.isDirty && m.userId ? 'Save draft and close' : 'Close'}
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {m.noEntitlement ? (
            <p className="hint">Your organisation doesn’t have an active Bendie or Bendie Planner plan. Contact your administrator to create events here.</p>
          ) : m.pendingDraft ? (
            <div className="py-6 text-center" role="region" aria-label="Unfinished event">
              <span className="material-symbols-outlined text-primary text-[32px]" aria-hidden="true">
                history
              </span>
              <h3 className="mt-2 text-base font-semibold text-on-surface">Continue setting up {m.pendingDraft.name ? `“${m.pendingDraft.name}”` : 'your unfinished event'}?</h3>
              <p className="text-sm text-on-surface-variant mt-1">
                {m.pendingDraft.savedAt ? `Saved on this device ${formatRelativeTime(new Date(m.pendingDraft.savedAt).toISOString())}. ` : ''}It hasn’t been created yet.
              </p>
              <div className="flex flex-wrap justify-center gap-2 mt-4">
                <button type="button" className="btn-primary" onClick={m.handleContinueDraft}>
                  Continue
                </button>
                <button type="button" className="btn-secondary" onClick={m.handleDiscard}>
                  Discard draft
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {briefAvailable && <BriefPanel organizationId={m.organizationId} onRead={onBriefRead} />}
              <div>
                <label className="label" htmlFor="ces-name">
                  Event name
                </label>
                <input
                  id="ces-name"
                  className={`input ${m.fieldErrors.name ? 'border-error' : ''}`}
                  value={m.form.name}
                  onChange={m.setField('name')}
                  placeholder="e.g. Annual Leadership Summit"
                  aria-invalid={!!m.fieldErrors.name}
                  aria-describedby={m.fieldErrors.name ? 'ces-name-error' : undefined}
                />
                {m.fieldErrors.name && (
                  <p id="ces-name-error" className="text-xs text-error mt-1">
                    {m.fieldErrors.name}
                  </p>
                )}
                {draft && <BriefMarker field={draft.name} label="event name" />}
              </div>

              <fieldset className="space-y-3">
                <legend className="label">When</legend>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-on-surface-variant" htmlFor="ces-start">
                      Starts
                    </label>
                    <input id="ces-start" className="input" type="date" value={m.form.starts_at} onChange={m.setField('starts_at')} />
                  </div>
                  <div>
                    <label className="text-xs text-on-surface-variant" htmlFor="ces-end">
                      Ends
                    </label>
                    <input
                      id="ces-end"
                      className={`input ${m.fieldErrors.ends_at ? 'border-error' : ''}`}
                      type="date"
                      value={m.form.ends_at}
                      onChange={m.setField('ends_at')}
                      min={m.form.starts_at || undefined}
                      aria-invalid={!!m.fieldErrors.ends_at}
                      aria-describedby={m.fieldErrors.ends_at ? 'ces-end-error' : undefined}
                    />
                  </div>
                </div>
                {m.fieldErrors.ends_at && (
                  <p id="ces-end-error" className="text-xs text-error">
                    {m.fieldErrors.ends_at}
                  </p>
                )}
                {draft && (
                  <div className="-mt-1">
                    <BriefMarker
                      field={draft.startDate.status === 'found' && draft.endDate.status === 'found' ? { ...draft.startDate, quote: draft.startDate.quote ?? draft.endDate.quote } : { value: null, status: 'needs_you' }}
                      label="dates"
                    />
                  </div>
                )}
                <TimeZoneField id="ces-timezone" label="Time zone" value={m.form.timezone} onChange={m.setTimeZone} error={m.fieldErrors.timezone} hint="Dates are days in this time zone. It also sets when attendees get reminders." />
                {draft && <BriefMarker field={draft.timeZone} label="time zone" />}
              </fieldset>

              {m.bothEntitled ? (
                <fieldset>
                  <legend className="label">Products</legend>
                  <div className="grid gap-2" role="radiogroup" aria-label="Products" aria-describedby={productError ? 'ces-product-error' : undefined}>
                    {PRODUCT_OPTIONS.map((opt) => {
                      const selected = m.productChoice === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          aria-label={opt.label}
                          aria-describedby={`ces-product-${opt.key}-desc`}
                          onClick={() => {
                            m.setProductChoice(opt.key);
                            setProductError(false);
                          }}
                          className={`flex items-start gap-3 text-left rounded-ui-md border px-3 py-2.5 ${selected ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'border-outline-variant hover:bg-surface-container-low'}`}
                        >
                          <span className="material-symbols-outlined text-[20px] text-primary mt-0.5" aria-hidden="true">
                            {selected ? 'radio_button_checked' : 'radio_button_unchecked'}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-on-surface">{opt.label}</span>
                            <span id={`ces-product-${opt.key}-desc`} className="block text-xs text-on-surface-variant">
                              {opt.desc}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {productError && (
                    <p id="ces-product-error" className="text-xs text-error mt-1">
                      Choose which products this event needs.
                    </p>
                  )}
                  {draft && draft.product.status !== 'needs_you' && (
                    <BriefMarker field={{ ...draft.product, value: draft.product.value ?? null }} />
                  )}
                </fieldset>
              ) : m.entitlementLoading ? (
                <p className="text-xs text-on-surface-variant" aria-busy="true">
                  Checking your organisation’s products…
                </p>
              ) : m.productChoice ? (
                <p className="text-xs text-on-surface-variant">Uses {PRODUCT_OPTIONS.find((o) => o.key === m.productChoice)?.label}.</p>
              ) : null}

              <div className="border-t border-outline-variant pt-3">
                <button
                  type="button"
                  aria-expanded={moreOpen}
                  aria-controls="ces-more"
                  onClick={() => setMoreOpen((v) => !v)}
                  className="w-full flex items-center justify-between h-control text-sm font-medium text-on-surface"
                >
                  More options (optional)
                  <span className={`material-symbols-outlined text-[20px] transition-transform duration-motion-fast ${moreOpen ? 'rotate-180' : ''}`} aria-hidden="true">
                    expand_more
                  </span>
                </button>
                {moreOpen && (
                  <div id="ces-more" className="space-y-4 pt-2">
                    <div>
                      <label className="label" htmlFor="ces-location">
                        Location
                      </label>
                      <input id="ces-location" className="input" value={m.form.location} onChange={m.setField('location')} placeholder="e.g. Nairobi" />
                      {draft && <BriefMarker field={draft.location} label="location" />}
                    </div>
                    <div>
                      <label className="flex items-start gap-2 text-sm text-on-surface">
                        <input type="checkbox" className="mt-1" checked={modulesOpen} onChange={(e) => setModulesOpen(e.target.checked)} />
                        <span>
                          Choose modules now
                          <span className="block text-xs text-on-surface-variant">Otherwise every module is shown; change it any time in Modules &amp; visibility.</span>
                        </span>
                      </label>
                      {modulesOpen &&
                        (m.products.length === 0 ? (
                          <p className="hint mt-2">Choose products first.</p>
                        ) : (
                          <div className="mt-3">
                            <ModulePicker products={m.products} selected={m.modules} onChange={m.setModules} />
                            {draft && <BriefModules modules={draft.modules.filter((x) => optionalModuleKeysForProducts(m.products).includes(x.key))} />}
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-outline-variant flex flex-wrap items-center gap-3">
          {m.isDirty && m.userId && m.lastLocalSave && !m.pendingDraft && (
            <span className="inline-flex items-center gap-1 text-xs text-on-surface-variant" role="status">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                devices
              </span>
              Draft saved on this device
            </span>
          )}
          <span className="ml-auto flex gap-2">
            <button type="button" className="btn-secondary" onClick={close} disabled={m.saving}>
              {m.isDirty && m.userId ? 'Save & exit' : 'Cancel'}
            </button>
            {!m.noEntitlement && !m.pendingDraft && (
              <button type="button" className="btn-primary" onClick={submit} disabled={m.saving || (!m.canSubmit && !m.bothEntitled)}>
                {m.saving ? 'Creating…' : 'Create event'}
              </button>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
