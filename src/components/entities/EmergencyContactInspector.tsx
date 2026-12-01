'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { friendlyError } from '@/lib/userFacingError';
import { useConfirm } from '@/contexts/ConfirmContext';
import { useDirtyGuard } from '@/components/form/DirtyGuard';
import { resolverFrom } from '@/components/form/resolverFrom';
import { Field } from '@/components/form/Field';
import { InspectorFooter } from '@/components/form/InspectorFooter';
import { nextOrder } from '@/lib/content/order';
import {
  SAVEABLE_CONTACT_TYPES,
  CONTACT_TYPE_LABEL,
  EMPTY_EMERGENCY_CONTACT,
  contactToInput,
  createEmergencyContact,
  deleteEmergencyContact,
  updateEmergencyContact,
  validateEmergencyContact,
  type EmergencyContact,
  type EmergencyContactInput,
} from '@/lib/content/emergency';

/* Feature 035 — emergency contact inspector (Studio 2.0): today's fields and
 * message; new contacts go to the end; edits keep the order. */

const resolver = resolverFrom<EmergencyContactInput>(validateEmergencyContact);

export function EmergencyContactInspector({
  eventId,
  contact,
  contacts,
  onSaved,
  onDeleted,
  onCancel,
}: {
  eventId: string;
  contact: EmergencyContact | null;
  contacts: EmergencyContact[];
  onSaved: (id: string, wasNew: boolean) => Promise<void> | void;
  onDeleted: () => void;
  onCancel: () => void;
}) {
  const confirm = useConfirm();
  const isNew = contact === null;
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<EmergencyContactInput>({ defaultValues: contact ? contactToInput(contact) : EMPTY_EMERGENCY_CONTACT, resolver, mode: 'onSubmit', reValidateMode: 'onChange' });
  const [deleting, setDeleting] = useState(false);
  useDirtyGuard(isDirty && !isSubmitting);

  const onSubmit = handleSubmit(async (values) => {
    if (isNew) {
      const { data, error } = await createEmergencyContact(supabase, eventId, values, nextOrder(contacts));
      if (error || !data) return void toast.error(friendlyError(error, 'We couldn’t add this contact. Try again.'));
      toast.success('Contact added');
      reset(values);
      await onSaved(data.id, true);
    } else {
      const { data, error } = await updateEmergencyContact(supabase, contact.id, values);
      if (error || !data?.length) return void toast.error(error ? friendlyError(error) : 'You don’t have permission to change this contact.');
      toast.success('Updated');
      reset(values);
      await onSaved(contact.id, false);
    }
  });

  const onDelete = async () => {
    if (!contact) return;
    if (!(await confirm({ message: `Delete "${contact.name}"?`, confirmLabel: 'Delete', destructive: true }))) return;
    setDeleting(true);
    const { error } = await deleteEmergencyContact(supabase, contact.id);
    setDeleting(false);
    if (error) return void toast.error(friendlyError(error));
    toast.success('Deleted');
    reset();
    onDeleted();
  };

  const fp = (name: keyof EmergencyContactInput) => ({
    id: `emergency-${name}`,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `emergency-${name}-error` : undefined,
    className: `input ${errors[name] ? 'border-error' : ''}`,
  });
  const image = watch('image_url');

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col min-h-full">
      <div className="grid grid-cols-1 gap-4">
        <Field id="emergency-name" label="Name (required)" error={errors.name?.message}>
          <input {...fp('name')} {...register('name')} placeholder="City police" autoComplete="off" />
        </Field>
        <Field id="emergency-phone" label="Phone (required)" error={errors.phone?.message && !errors.name ? errors.phone.message : undefined}>
          <input {...fp('phone')} {...register('phone')} placeholder="10111" inputMode="tel" />
        </Field>
        <Field id="emergency-type" label="Type">
          <select {...fp('type')} {...register('type')}>
            {SAVEABLE_CONTACT_TYPES.map((t) => (
              <option key={t} value={t}>
                {CONTACT_TYPE_LABEL(t)}
              </option>
            ))}
          </select>
        </Field>
        <Field id="emergency-location" label="Location">
          <input {...fp('location')} {...register('location')} placeholder="Gate A" />
        </Field>
        <Field id="emergency-description" label="Description">
          <textarea {...fp('description')} {...register('description')} className={`${fp('description').className} h-20 resize-y`} data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false" />
        </Field>
        <Field id="emergency-image_url" label="Image URL">
          <input {...fp('image_url')} {...register('image_url')} placeholder="https://…" />
        </Field>
        {image?.trim() && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="h-28 w-full rounded-ui-md object-cover border border-outline-variant" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
        )}
      </div>
      <InspectorFooter busy={isSubmitting || deleting} saving={isSubmitting} isNew={isNew} saveLabel="Add contact" onCancel={onCancel} onDelete={onDelete} deleting={deleting} />
    </form>
  );
}
