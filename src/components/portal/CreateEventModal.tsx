'use client';

import { saveBrief } from '@/lib/ai/briefStore';
import type { BriefKind } from '@/lib/ai/eventBrief';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { isProductActiveForOrg } from '@/lib/eventAuth';
import { EVENTS_SELECT_COLUMNS, type EventRow } from '@/lib/eventColumns';
import { markProductsConfigured, optionalModuleKeysForProducts } from '@/lib/eventModules';
import { useAuth } from '@/contexts/AuthContext';
import { detectTimeZone, isListedTimeZone } from '@/lib/eventTimeZone';
import type { ProductKey } from '@/lib/productNavigation';
import toast from 'react-hot-toast';
import { CreateEventSheetV2 } from '@/components/org/CreateEventSheetV2';
import { guidedStorageKey } from '@/lib/guided/steps';
import { productsFor, type ProductChoice } from '@/lib/createEventOptions';

type Event = EventRow;
type StepKey = 'basics' | 'product' | 'modules' | 'ready';

type CreateEventModalProps = {
  open: boolean;
  organizationId: string;
  onClose: () => void;
  onCreated: (event: Event) => void;
  /**
   * Feature 006 (FR-042/FR-044): the product context the modal was opened
   * from. Only ever changes the INITIAL selection when the organization is
   * entitled to both products — the user remains free to change it before
   * submitting, and Feature 004's server-side validation stays authoritative
   * regardless of what this prop suggests.
   */
  initialProduct?: ProductKey;
};

const EMPTY_FORM = { name: '', location: '', starts_at: '', ends_at: '', timezone: '' };

/** Feature 024: a fresh form starts with the organiser's computer time zone. */
const freshForm = () => ({ ...EMPTY_FORM, timezone: detectTimeZone() ?? '' });

type Draft = {
  form: typeof EMPTY_FORM;
  productChoice: ProductChoice | null;
  modules: string[];
  /** "Skip for now" on the Modules step — create with no module preference (every module shown). */
  modulesSkipped?: boolean;
  step: StepKey;
  savedAt?: number;
};

/** Drafts older than this are treated as abandoned and cleared rather than offered. */
const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;




/**
 * Feature 016 — durable, on-device event-creation draft (localStorage).
 *
 * - Scope: one draft per USER per ORGANISATION (key includes both ids), so
 *   switching organisation — or another person signing in on the same browser —
 *   can never surface someone else's draft. No user id → no persistence.
 * - Survives Back/Next, closing the dialog, refresh, closing the browser and
 *   coming back later on the same device. Cross-device recovery would need a
 *   server draft model and is deferred.
 * - Local only: written as the user types, zero network traffic. Deliberately
 *   NOT a server draft: creating any server row before the final "Create event"
 *   would mean half-provisioned events (Feature 004 provisions on create).
 * - Never restored silently: on open the user chooses Continue or Discard.
 * - Cleared on successful creation, on Discard, and after 30 days.
 * Contents are the basics typed so far (name, dates, location, product and
 * module choices) — no attendee or personal data.
 */
const draftKey = (organizationId: string, userId: string) => `bendie.portal.createEventDraft.${userId}.${organizationId}`;

function readDraft(organizationId: string, userId: string): Draft | null {
  try {
    const raw = localStorage.getItem(draftKey(organizationId, userId));
    if (!raw) return null;
    const draft = JSON.parse(raw) as Draft;
    if (draft.savedAt && Date.now() - draft.savedAt > DRAFT_MAX_AGE_MS) {
      localStorage.removeItem(draftKey(organizationId, userId));
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

function writeDraft(organizationId: string, userId: string | null, draft: Draft | null) {
  if (!userId) return;
  try {
    if (draft) localStorage.setItem(draftKey(organizationId, userId), JSON.stringify(draft));
    else localStorage.removeItem(draftKey(organizationId, userId));
  } catch {
    // Storage unavailable — the draft still lives in memory for this session.
  }
}

export function CreateEventModal({ open, organizationId, onClose, onCreated, initialProduct }: CreateEventModalProps) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [rawStep, setStep] = useState<StepKey>('basics');
  const [modules, setModules] = useState<string[]>([]);
  const [draftReady, setDraftReady] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<Draft | null>(null);
  // The continued draft's product choice, applied whenever the entitlement check resolves
  // (it may still be in flight when the user clicks "Continue setup").
  const continuedDraftProductRef = useRef<ProductChoice | null>(null);
  const [modulesSkipped, setModulesSkipped] = useState(false);
  const [lastLocalSave, setLastLocalSave] = useState<number | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; ends_at?: string; timezone?: string }>({});
  const { user } = useAuth();
  const userId = user?.id ?? null;

  // Feature 004: entitlement-driven product selection. Checked fresh every
  // time the modal opens for this organization — never cached across a
  // session, since an entitlement can change between visits. The server
  // (create_event_with_products, and the route calling it) remains the
  // authoritative check regardless of what this state shows; this is UX
  // only (research.md §17).
  const [bendieActive, setBendieActive] = useState<boolean | null>(null);
  const [plannerActive, setPlannerActive] = useState<boolean | null>(null);
  const [productChoice, setProductChoice] = useState<ProductChoice | null>(null);
  // Feature 056 — the brief the sheet was filled from (kept for the new event after creating),
  // and the values the last brief put in, so a second brief never overwrites what was typed.
  const briefRef = useRef<{ text: string; documentName: string; counts: Record<BriefKind, number> } | null>(null);
  const prefilledRef = useRef<Partial<Record<keyof typeof EMPTY_FORM | 'modules' | 'product', string>>>({});
  // A product the organiser clicked (not the page's default) is never replaced by a brief.
  const productClickedRef = useRef(false);

  useEffect(() => {
    if (!open || !organizationId) return;
    const draft = userId ? readDraft(organizationId, userId) : null;
    setForm(freshForm());
    setModules([]);
    setModulesSkipped(false);
    setStep('basics');
    setFieldErrors({});
    setLastLocalSave(draft?.savedAt ?? null);
    // Never restore silently — offer it, and don't write anything until the user decides.
    const offer = draft && (draft.form.name || draft.form.location || draft.modules.length) ? draft : null;
    setPendingDraft(offer);
    setDraftReady(!offer);
    continuedDraftProductRef.current = null;
    // A fresh idempotency key per modal-open, not regenerated on a
    // resubmit-after-error within the same open (research.md §7) — a
    // resubmission of the SAME logical request must reuse it so the
    // server-side idempotency check can recognize a retry rather than a
    // new request.
    setIdempotencyKey(crypto.randomUUID());
    briefRef.current = null;
    prefilledRef.current = {};
    productClickedRef.current = false;
    setBendieActive(null);
    setPlannerActive(null);
    setProductChoice(null);

    let cancelled = false;
    Promise.all([isProductActiveForOrg(organizationId, 'bendie'), isProductActiveForOrg(organizationId, 'planner')]).then(
      ([bendie, planner]) => {
        if (cancelled) return;
        setBendieActive(bendie);
        setPlannerActive(planner);
        if (bendie && !planner) setProductChoice('bendie');
        else if (!bendie && planner) setProductChoice('planner');
        // Both active: the Feature 006 hint (a continued draft applies its own choice
        // when the user picks "Continue setup"); otherwise no auto-selection — the user
        // must choose (FR-004). Neither active: productChoice stays null, creation stays disabled.
        else if (bendie && planner) setProductChoice(continuedDraftProductRef.current ?? initialProduct ?? null);
      }
    );

    return () => {
      cancelled = true;
      setDraftReady(false);
    };
  }, [open, organizationId, initialProduct, userId]);

  // Keep the on-device draft in step with every change (local only, no network).
  useEffect(() => {
    if (!open || !organizationId || !draftReady) return;
    const hasContent = Boolean(form.name || form.location || form.starts_at || form.ends_at || modules.length);
    const savedAt = Date.now();
    writeDraft(organizationId, userId, hasContent ? { form, productChoice, modules, modulesSkipped, step: rawStep, savedAt } : null);
    setLastLocalSave(hasContent && userId ? savedAt : null);
  }, [open, organizationId, userId, draftReady, form, productChoice, modules, modulesSkipped, rawStep]);

  // A client-side "does the Planner mapping exist" preflight used to live
  // here (FR-019, research.md §17), reading `organization_planner_links`
  // directly. Removed (review finding, 2026-09-16): that table's only RLS
  // policy is `portal_is_global_admin()`, so the read silently came back
  // empty for every ordinary org owner/admin. The server
  // (`POST /api/events/create` → `create_event_with_products`) is fully
  // authoritative for this check and surfaces `planner_mapping_missing`'s
  // friendly message through the ordinary error-toast path below.

  const bothEntitled = bendieActive === true && plannerActive === true;
  const products = productsFor(productChoice);
  // Selections for products not currently chosen are kept in state (so switching
  // Both → Bendie → Both loses nothing) but never shown or submitted.
  const submittedModules = modules.filter((k) => optionalModuleKeysForProducts(products).includes(k));

  if (!open) return null;

  const setField = (field: keyof typeof EMPTY_FORM) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (field === 'name' || field === 'ends_at' || field === 'starts_at') setFieldErrors((prev) => ({ ...prev, name: field === 'name' ? undefined : prev.name, ends_at: undefined }));
  };
  const setTimeZone = (value: string) => {
    setForm((prev) => ({ ...prev, timezone: value }));
    setFieldErrors((prev) => ({ ...prev, timezone: undefined }));
  };

  /**
   * Feature 056 — fill the form from a brief. A field is only filled while it's empty or still
   * holds what the previous brief put there (never over something the organiser typed).
   */
  const prefill = (values: { name?: string; starts_at?: string; ends_at?: string; timezone?: string; location?: string; product?: ProductChoice; modules?: string[] }) => {
    const was = prefilledRef.current;
    setForm((prev) => {
      const next = { ...prev };
      for (const k of ['name', 'starts_at', 'ends_at', 'timezone', 'location'] as const) {
        const v = values[k];
        if (v && (!prev[k] || prev[k] === was[k])) {
          next[k] = v;
          was[k] = v;
        }
      }
      return next;
    });
    if (values.product && bothEntitled && (!productClickedRef.current || productChoice === was.product)) {
      setProductChoice(values.product);
      was.product = values.product;
    }
    if (values.modules?.length && (!modules.length || modules.join(',') === was.modules)) {
      setModules(values.modules);
      was.modules = values.modules.join(',');
    }
    setFieldErrors({});
  };
  const setBrief = (brief: { text: string; documentName: string; counts: Record<BriefKind, number> } | null) => {
    briefRef.current = brief;
  };

  const noEntitlement = bendieActive === false && plannerActive === false;
  const canSubmit = !!productChoice && !noEntitlement;
  const isDirty = Boolean(form.name || form.location || form.starts_at || form.ends_at || modules.length);

  // Field-level validation (Feature 016 reliability pass): the message sits next to
  // the field, input is never cleared, and it disappears as soon as the field is fixed.
  const validateStep = (key: StepKey): boolean => {
    if (key === 'basics') {
      const errors: { name?: string; ends_at?: string; timezone?: string } = {};
      if (!form.name.trim()) errors.name = 'Give your event a name — for example “Annual Leadership Summit”.';
      if (form.starts_at && form.ends_at && form.ends_at < form.starts_at) errors.ends_at = 'The end date is before the start date. Choose the same day or a later one.';
      // Feature 024 (FR-001, FR-003): required, and only names from the list.
      if (!isListedTimeZone(form.timezone)) errors.timezone = 'Choose a time zone from the list.';
      setFieldErrors(errors);
      if (errors.name || errors.ends_at || errors.timezone) return false;
    }
    if (key === 'product' && !productChoice) {
      toast.error('Choose which product this event needs');
      return false;
    }
    return true;
  };

  // Close keeps the on-device draft ("Save & exit"); only Discard removes it.
  const handleClose = () => onClose();
  const handleDiscard = () => {
    continuedDraftProductRef.current = null;
    // Removes only the local draft — never touches any real event.
    writeDraft(organizationId, userId, null);
    setPendingDraft(null);
    setForm(freshForm());
    setModules([]);
    setModulesSkipped(false);
    setStep('basics');
    setFieldErrors({});
    setLastLocalSave(null);
    if (bothEntitled) setProductChoice(initialProduct ?? null);
    setDraftReady(true);
  };
  const handleContinueDraft = () => {
    if (!pendingDraft) return;
    // Drafts saved before Feature 024 have no time zone — fill in the organiser's.
    setForm({ ...freshForm(), ...pendingDraft.form, timezone: pendingDraft.form.timezone || detectTimeZone() || '' });
    setModules(pendingDraft.modules ?? []);
    setModulesSkipped(Boolean(pendingDraft.modulesSkipped));
    setStep(pendingDraft.step ?? 'basics');
    // Remembered for the entitlement check if it hasn't resolved yet; applied now if it has.
    continuedDraftProductRef.current = pendingDraft.productChoice ?? null;
    if (bothEntitled && pendingDraft.productChoice) setProductChoice(pendingDraft.productChoice);
    setPendingDraft(null);
    setDraftReady(true);
  };

  // Feature 048b: the Studio 2.0 sheet says whether modules were chosen when it submits
  // (no option = the current flow's state, unchanged).
  const handleSave = async (opts?: { modulesSkipped?: boolean }) => {
    const skipModules = opts?.modulesSkipped ?? modulesSkipped;
    if (!validateStep('basics')) {
      setStep('basics');
      return;
    }
    if (!canSubmit || !productChoice || !idempotencyKey) return;

    setSaving(true);
    const res = await fetch('/api/events/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey,
        organizationId,
        name: form.name.trim(),
        location: form.location.trim() || null,
        startsAt: form.starts_at || null,
        endsAt: form.ends_at || null,
        // Feature 024: dates above are venue days in this zone; the server converts them.
        timeZone: form.timezone,
        products,
        // Skipped → send nothing: the event keeps "no preference" and shows every module.
        ...(skipModules ? {} : { modules: markProductsConfigured(submittedModules, products) }),
      }),
    });
    const result = await res.json().catch(() => ({}));
    setSaving(false);

    if (!res.ok || !result.ok) {
      toast.error(result.message || result.error || 'Failed to create event');
      return;
    }

    // The event exists from here on — the draft has done its job.
    writeDraft(organizationId, userId, null);
    setLastLocalSave(null);

    if (result.plannerProvisioningStatus === 'failed') {
      toast.error('Event created, but Bendie Planner setup didn’t complete — you can retry it from the event.');
    } else {
      toast.success('Event created');
    }
    if (result.timeZoneSaved === false) {
      toast.error('Event created, but its time zone wasn’t saved. Set it on the event’s Basics page to turn on attendee reminders.');
    }
    if (result.modulesSaved === false) {
      toast.error('Your module choices couldn’t be saved — every module is shown for now. Use Modules & visibility in the event’s sidebar.');
    }

    // Corrective fix (2026-09-23, live bug report): the event is already
    // durably created at this point — this read-back only hands the full row
    // to `onCreated`. Retries briefly, and even on failure still closes the
    // modal and tells the user honestly what happened, so a transient
    // read-after-write gap can never look like "it didn't create" and prompt
    // a duplicate.
    let event: Event | null = null;
    for (let attempt = 0; attempt < 3 && !event; attempt++) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 400));
      const { data, error } = await supabase.from('events').select(EVENTS_SELECT_COLUMNS).eq('id', result.eventId).maybeSingle();
      if (error) console.error('CreateEventModal: post-create read-back failed', error);
      if (data) event = data;
    }

    if (event) {
      // Feature 048b (doc 19 J1): a new event opens with Guided build on.
      if (userId) {
        try {
          localStorage.setItem(guidedStorageKey(userId, event.id), '1');
        } catch {
          /* not stored: Guided build falls back to its default */
        }
      }
      // Feature 056: keep the brief (this tab only) so the new event's Overview can offer the rest of it.
      if (briefRef.current) saveBrief(event.id, briefRef.current);
      onCreated(event);
    } else {
      toast.error('Event created, but the list couldn’t refresh automatically — reload the page to see it.');
      onClose();
    }
    setForm(EMPTY_FORM);
    setModules([]);
    setStep('basics');
  };


  // Feature 048b: one sheet (doc 19 J1); 071 removed the old layout's step-by-step dialog.
  return (
    <CreateEventSheetV2
      m={{
        form,
        setField,
        setTimeZone,
        fieldErrors,
        noEntitlement,
        entitlementLoading: bendieActive === null || plannerActive === null,
        bothEntitled,
        productChoice,
        setProductChoice: (c: ProductChoice) => {
          productClickedRef.current = true;
          setProductChoice(c);
        },
        products,
        modules,
        setModules,
        pendingDraft: pendingDraft ? { name: pendingDraft.form.name, savedAt: pendingDraft.savedAt ?? null } : null,
        handleContinueDraft,
        handleDiscard,
        isDirty,
        userId,
        lastLocalSave,
        saving,
        canSubmit,
        handleSave,
        handleClose,
        organizationId,
        prefill,
        setBrief,
      }}
    />
  );
}
