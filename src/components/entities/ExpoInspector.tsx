'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { friendlyError } from '@/lib/userFacingError';
import { useConfirm } from '@/contexts/ConfirmContext';
import { useEvent } from '@/contexts/EventContext';
import { useDirtyGuard } from '@/components/form/DirtyGuard';
import { resolverFrom } from '@/components/form/resolverFrom';
import { Field } from '@/components/form/Field';
import { InspectorFooter } from '@/components/form/InspectorFooter';
import { ImageField } from '@/components/portal/ImageField';
import { TagInput } from '@/components/portal/TagInput';
import { InspectorAssetPicker } from '@/components/form/InspectorAssetPicker';
import { AllEventsNote } from '@/components/data/AllEventsBadge';
import { nextOrder } from '@/lib/content/order';
import {
  EMPTY_EXPO,
  createExpo,
  deleteExpo,
  expoToInput,
  nextExpoInput,
  updateExpo,
  validateExpo,
  type ExpoInput,
  type ExpoSpace,
} from '@/lib/content/expo';

/* Feature 035 — Expo entry inspector (Studio 2.0): every field of today's form,
 * logo from the organisation library, "Apply to all events", Save and add another
 * (keeps exhibitor/sponsor). New entries go to the end of the directory. */

const resolver = resolverFrom<ExpoInput>(validateExpo);

export function ExpoInspector({
  eventId,
  entry,
  entries,
  onSaved,
  onDeleted,
  onCancel,
}: {
  eventId: string;
  entry: ExpoSpace | null;
  entries: ExpoSpace[];
  onSaved: (id: string, wasNew: boolean, stayNew: boolean) => Promise<void> | void;
  onDeleted: () => void;
  onCancel: () => void;
}) {
  const confirm = useConfirm();
  const { currentEvent } = useEvent();
  const isNew = entry === null;
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ExpoInput>({ defaultValues: entry ? expoToInput(entry) : EMPTY_EXPO, resolver, mode: 'onSubmit', reValidateMode: 'onChange' });
  const [deleting, setDeleting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  useDirtyGuard(isDirty && !isSubmitting);

  const save = async (values: ExpoInput, stayNew: boolean) => {
    if (isNew) {
      const { data, error } = await createExpo(supabase, eventId, values, nextOrder(entries));
      if (error || !data) return void toast.error(friendlyError(error, 'We couldn’t add this entry. Try again.'));
      toast.success('Added');
      reset(stayNew ? nextExpoInput(values) : values);
      await onSaved(data.id, true, stayNew);
    } else {
      const { data, error } = await updateExpo(supabase, eventId, entry.id, values);
      if (error || !data?.length) return void toast.error(error ? friendlyError(error) : 'You don’t have permission to change this entry.');
      toast.success('Updated');
      reset(values);
      await onSaved(entry.id, false, false);
    }
  };
  const onSubmit = handleSubmit((v) => save(v, false));
  const onSaveAndAdd = handleSubmit((v) => save(v, true));

  const onDelete = async () => {
    if (!entry) return;
    if (!(await confirm({ message: `Delete "${entry.name}"?`, confirmLabel: 'Delete', destructive: true }))) return;
    setDeleting(true);
    const { error } = await deleteExpo(supabase, entry.id);
    setDeleting(false);
    if (error) return void toast.error(friendlyError(error));
    toast.success('Deleted');
    reset();
    onDeleted();
  };

  const fp = (name: keyof ExpoInput) => ({
    id: `expo-${name}`,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `expo-${name}-error` : undefined,
    className: `input ${errors[name] ? 'border-error' : ''}`,
  });
  const ta = { 'data-gramm': 'false', 'data-gramm_editor': 'false', 'data-enable-grammarly': 'false' } as const;
  const isGlobal = watch('is_global');

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col min-h-full">
      <div className="grid grid-cols-1 gap-4">
        {isGlobal && <AllEventsNote />}
        <Field id="expo-name" label="Company name (required)" error={errors.name?.message}>
          <input {...fp('name')} {...register('name')} placeholder="TechCorp Solutions" autoComplete="off" />
        </Field>
        <Field id="expo-summary" label="Summary" hint="One line shown on the list card.">
          <input {...fp('summary')} {...register('summary')} />
        </Field>
        <ImageField
          label="Logo or image"
          value={watch('image_url')}
          onChange={(url) => setValue('image_url', url, { shouldDirty: true })}
          onBrowse={currentEvent?.organization_id ? () => setPickerOpen(true) : undefined}
          compact
        />
        <div>
          <span className="label">Chips</span>
          <TagInput value={watch('chips')} onChange={(chips) => setValue('chips', chips, { shouldDirty: true })} placeholder="POS devices" />
          <p className="hint">Short tags shown on the card, e.g. “POS devices”, “Loans”.</p>
        </div>
        <Field id="expo-intro" label="Intro">
          <textarea {...fp('intro')} {...register('intro')} className={`${fp('intro').className} h-20 resize-y`} placeholder="Detail-page intro paragraph" {...ta} />
        </Field>
        <Field id="expo-offering" label="What they’re offering">
          <textarea {...fp('offering')} {...register('offering')} className={`${fp('offering').className} h-20 resize-y`} placeholder="Detail-page offering" {...ta} />
        </Field>
        <Field id="expo-contact_name" label="Contact name">
          <input {...fp('contact_name')} {...register('contact_name')} />
        </Field>
        <Field id="expo-contact_email" label="Contact email">
          <input {...fp('contact_email')} {...register('contact_email')} type="email" />
        </Field>
        <Field id="expo-contact_phone" label="Contact phone" hint="Powers the in-app “Call booth” button.">
          <input {...fp('contact_phone')} {...register('contact_phone')} />
        </Field>
        <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
          <legend className="sr-only">Type and visibility</legend>
          <label className="flex items-center gap-2 cursor-pointer text-sm text-on-surface">
            <input type="checkbox" className="w-4 h-4 accent-primary" {...register('is_exhibitor')} /> Exhibitor
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-sm text-on-surface">
            <input type="checkbox" className="w-4 h-4 accent-primary" {...register('is_sponsor')} /> Sponsor
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-sm text-on-surface">
            <input type="checkbox" className="w-4 h-4 accent-primary" {...register('is_global')} /> Apply to all events
          </label>
        </fieldset>
      </div>
      <InspectorFooter
        busy={isSubmitting || deleting}
        saving={isSubmitting}
        isNew={isNew}
        saveLabel="Add to directory"
        onCancel={onCancel}
        onSaveAndAdd={() => void onSaveAndAdd()}
        onDelete={onDelete}
        deleting={deleting}
      />
      {currentEvent?.organization_id && (
        <InspectorAssetPicker
          open={pickerOpen}
          organizationId={currentEvent.organization_id}
          onClose={() => setPickerOpen(false)}
          onSelect={(url) => setValue('image_url', url, { shouldDirty: true })}
        />
      )}
    </form>
  );
}
