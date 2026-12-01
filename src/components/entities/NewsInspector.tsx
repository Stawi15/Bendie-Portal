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
import { InspectorAssetPicker } from '@/components/form/InspectorAssetPicker';
import { ImageField } from '@/components/portal/ImageField';
import { TagInput } from '@/components/portal/TagInput';
import { AllEventsNote } from '@/components/data/AllEventsBadge';
import {
  createNews,
  deleteNews,
  emptyNews,
  newsToInput,
  nowLocal,
  updateNews,
  validateNews,
  type NewsInput,
  type NewsItem,
} from '@/lib/content/news';

/* Feature 035 — News article inspector (Studio 2.0): every field of today's form;
 * the published time is edited in local time, so re-saving never shifts it;
 * Save and add another keeps the themes and resets the time to now. */

const resolver = resolverFrom<NewsInput>(validateNews);

export function NewsInspector({
  eventId,
  item,
  onSaved,
  onDeleted,
  onCancel,
}: {
  eventId: string;
  item: NewsItem | null;
  onSaved: (id: string, wasNew: boolean, stayNew: boolean) => Promise<void> | void;
  onDeleted: () => void;
  onCancel: () => void;
}) {
  const confirm = useConfirm();
  const { currentEvent } = useEvent();
  const isNew = item === null;
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<NewsInput>({ defaultValues: item ? newsToInput(item) : emptyNews(nowLocal()), resolver, mode: 'onSubmit', reValidateMode: 'onChange' });
  const [deleting, setDeleting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  useDirtyGuard(isDirty && !isSubmitting);

  const save = async (values: NewsInput, stayNew: boolean) => {
    if (isNew) {
      const { data, error } = await createNews(supabase, eventId, values);
      if (error || !data) return void toast.error(friendlyError(error, 'We couldn’t add this article. Try again.'));
      toast.success('Article added');
      reset(stayNew ? { ...emptyNews(nowLocal()), themes: values.themes } : values);
      await onSaved(data.id, true, stayNew);
    } else {
      const { data, error } = await updateNews(supabase, eventId, item.id, values);
      if (error || !data?.length) return void toast.error(error ? friendlyError(error) : 'You don’t have permission to change this article.');
      toast.success('Article updated');
      reset(values);
      await onSaved(item.id, false, false);
    }
  };
  const onSubmit = handleSubmit((v) => save(v, false));
  const onSaveAndAdd = handleSubmit((v) => save(v, true));

  const onDelete = async () => {
    if (!item) return;
    if (!(await confirm({ message: `Delete "${item.title}"?`, confirmLabel: 'Delete', destructive: true }))) return;
    setDeleting(true);
    const { error } = await deleteNews(supabase, item.id);
    setDeleting(false);
    if (error) return void toast.error(friendlyError(error));
    toast.success('Deleted');
    reset();
    onDeleted();
  };

  const fp = (name: keyof NewsInput) => ({
    id: `news-${name}`,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `news-${name}-error` : undefined,
    className: `input ${errors[name] ? 'border-error' : ''}`,
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col min-h-full">
      <div className="grid grid-cols-1 gap-4">
        {watch('is_global') && <AllEventsNote />}
        <Field id="news-title" label="Title (required)" error={errors.title?.message}>
          <input {...fp('title')} {...register('title')} autoComplete="off" />
        </Field>
        <Field id="news-summary" label="Summary" hint="Short preview on the Featured and More stories cards.">
          <input {...fp('summary')} {...register('summary')} />
        </Field>
        <Field id="news-body" label="Body" hint="Separate paragraphs with a blank line; the app shows each as its own block.">
          <textarea {...fp('body')} {...register('body')} className={`${fp('body').className} h-48 resize-y`} data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false" />
        </Field>
        <ImageField
          label="Image"
          value={watch('image_url')}
          onChange={(url) => setValue('image_url', url, { shouldDirty: true })}
          onBrowse={currentEvent?.organization_id ? () => setPickerOpen(true) : undefined}
          compact
        />
        <div>
          <span className="label">Themes</span>
          <TagInput value={watch('themes')} onChange={(themes) => setValue('themes', themes, { shouldDirty: true })} placeholder="AI, Fintech" />
          <p className="hint">Shown as “Summit themes” on the article, and used by the News Feed’s theme filter.</p>
        </div>
        <Field id="news-registration_url" label="Registration link" hint="Powers “Register now”; the button is hidden when blank.">
          <input {...fp('registration_url')} {...register('registration_url')} type="url" placeholder="https://…" />
        </Field>
        <Field id="news-read_time_minutes" label="Read time (minutes)" hint="Estimated automatically when blank.">
          <input {...fp('read_time_minutes')} {...register('read_time_minutes')} type="number" min={0} />
        </Field>
        <Field id="news-published_at" label="Published">
          <input {...fp('published_at')} {...register('published_at')} type="datetime-local" />
        </Field>
        <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
          <legend className="sr-only">Placement</legend>
          <label className="flex items-center gap-2 cursor-pointer text-sm text-on-surface">
            <input type="checkbox" className="w-4 h-4 accent-primary" {...register('is_featured')} /> Featured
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
        saveLabel="Add article"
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
