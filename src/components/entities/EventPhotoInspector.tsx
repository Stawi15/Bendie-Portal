'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { friendlyError } from '@/lib/userFacingError';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm } from '@/contexts/ConfirmContext';
import { useEvent } from '@/contexts/EventContext';
import { useDirtyGuard } from '@/components/form/DirtyGuard';
import { resolverFrom } from '@/components/form/resolverFrom';
import { Field } from '@/components/form/Field';
import { InspectorFooter } from '@/components/form/InspectorFooter';
import { InspectorAssetPicker } from '@/components/form/InspectorAssetPicker';
import { ImageField } from '@/components/portal/ImageField';
import { nextOrder } from '@/lib/content/order';
import {
  EMPTY_EVENT_PHOTO,
  createEventPhoto,
  deleteEventPhoto,
  photoToInput,
  updateEventPhoto,
  validateEventPhoto,
  type EventPhoto,
  type EventPhotoInput,
} from '@/lib/media/eventPhotos';

/* Feature 037 — event photo inspector (Studio 2.0): image (upload or the organisation
 * library), caption and Featured; new photos go to the end; edits keep the order. */

const resolver = resolverFrom<EventPhotoInput>(validateEventPhoto);

export function EventPhotoInspector({
  eventId,
  photo,
  photos,
  onSaved,
  onDeleted,
  onCancel,
}: {
  eventId: string;
  photo: EventPhoto | null;
  photos: EventPhoto[];
  onSaved: (id: string, wasNew: boolean) => Promise<void> | void;
  onDeleted: () => void;
  onCancel: () => void;
}) {
  const confirm = useConfirm();
  const { user } = useAuth();
  const { currentEvent } = useEvent();
  const isNew = photo === null;
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<EventPhotoInput>({ defaultValues: photo ? photoToInput(photo) : EMPTY_EVENT_PHOTO, resolver, mode: 'onSubmit', reValidateMode: 'onChange' });
  const [deleting, setDeleting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  useDirtyGuard(isDirty && !isSubmitting);

  const onSubmit = handleSubmit(async (values) => {
    if (isNew) {
      const { data, error } = await createEventPhoto(supabase, eventId, values, nextOrder(photos), user?.id ?? null);
      if (error || !data) return void toast.error(friendlyError(error, 'We couldn’t add this photo. Try again.'));
      toast.success('Photo added');
      reset(values);
      await onSaved(data.id, true);
    } else {
      const { data, error } = await updateEventPhoto(supabase, photo.id, values);
      if (error || !data?.length) return void toast.error(error ? friendlyError(error) : 'You don’t have permission to change this photo.');
      toast.success('Photo updated');
      reset(values);
      await onSaved(photo.id, false);
    }
  });

  const onDelete = async () => {
    if (!photo) return;
    if (!(await confirm({ message: 'Delete this photo?', confirmLabel: 'Delete', destructive: true }))) return;
    setDeleting(true);
    const { error } = await deleteEventPhoto(supabase, photo.id);
    setDeleting(false);
    if (error) return void toast.error(friendlyError(error));
    toast.success('Deleted');
    reset();
    onDeleted();
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col min-h-full">
      <div className="grid grid-cols-1 gap-4">
        <div>
          <ImageField
            label="Image (required)"
            hint="Uploads to the organisation’s shared asset library"
            value={watch('image_url')}
            onChange={(url) => setValue('image_url', url, { shouldDirty: true, shouldValidate: !!errors.image_url })}
            onBrowse={currentEvent?.organization_id ? () => setPickerOpen(true) : undefined}
          />
          {errors.image_url && (
            <p id="photo-image_url-error" className="text-xs text-error mt-1">
              {errors.image_url.message}
            </p>
          )}
        </div>
        <Field id="photo-caption" label="Caption">
          <input id="photo-caption" className="input" {...register('caption')} placeholder="Sunset over the main stage" />
        </Field>
        <label className="flex items-center gap-2 cursor-pointer text-sm text-on-surface">
          <input type="checkbox" className="w-4 h-4 accent-primary" {...register('is_featured')} /> Featured
        </label>
      </div>
      <InspectorFooter busy={isSubmitting || deleting} saving={isSubmitting} isNew={isNew} saveLabel="Add photo" onCancel={onCancel} onDelete={onDelete} deleting={deleting} />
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
