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
import { Avatar } from '@/components/portal/Avatar';
import { nextOrder } from '@/lib/content/order';
import {
  EMPTY_SUPPORT_CONTACT,
  deleteSupportContact,
  groupOf,
  saveSupportContact,
  supportToInput,
  validateSupportContact,
  type SupportContact,
  type SupportContactInput,
} from '@/lib/content/infoCenter';

/* Feature 035 — support contact inspector (Studio 2.0): today's fields, the
 * access-screen ("Contact Organizer") rules — phone or email required, confirm
 * before replacing the current one, one per event, restore on failure — and the
 * public-visibility warning. New contacts go to the end of their group. */

const resolver = resolverFrom<SupportContactInput>(validateSupportContact);

export function SupportContactInspector({
  eventId,
  contact,
  contacts,
  defaultGroup,
  onSaved,
  onDeleted,
  onCancel,
  onRefresh,
}: {
  eventId: string;
  contact: SupportContact | null;
  contacts: SupportContact[];
  defaultGroup?: string;
  onSaved: (id: string, wasNew: boolean) => Promise<void> | void;
  onDeleted: () => void;
  onCancel: () => void;
  onRefresh: () => void;
}) {
  const confirm = useConfirm();
  const isNew = contact === null;
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<SupportContactInput>({
    defaultValues: contact ? supportToInput(contact) : { ...EMPTY_SUPPORT_CONTACT, contact_group: defaultGroup ?? '' },
    resolver,
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });
  const [deleting, setDeleting] = useState(false);
  useDirtyGuard(isDirty && !isSubmitting);

  const accessContact = contacts.find((c) => c.show_on_access_screen) ?? null;
  const groups = Array.from(new Set(contacts.map(groupOf)));
  const onAccess = watch('show_on_access_screen');
  const name = watch('name');
  const avatar = watch('avatar_url');

  const onSubmit = handleSubmit(async (values) => {
    // FR-004: at most one per event — confirm replacing the current one.
    const replacing = values.show_on_access_screen && accessContact && accessContact.id !== contact?.id ? accessContact : null;
    if (
      replacing &&
      !(await confirm({
        title: 'Replace the Contact Organizer contact?',
        message: `${values.name.trim()} will replace ${replacing.name} on the app's access screen. ${replacing.name} will no longer be shown there.`,
        confirmLabel: 'Replace',
      }))
    )
      return;
    const group = values.contact_group || null;
    const displayOrder = contact ? contact.display_order : nextOrder(contacts.filter((c) => (c.contact_group ?? null) === group));
    const result = await saveSupportContact(supabase, { eventId, editingId: contact?.id ?? null, form: values, displayOrder, replacing }, (e) =>
      friendlyError(e as Parameters<typeof friendlyError>[0])
    );
    if (!result.ok) {
      toast.error(result.message);
      if (result.refresh) onRefresh();
      return;
    }
    toast.success(contact ? 'Contact updated' : 'Contact added');
    reset(values);
    await onSaved(result.id, isNew);
  });

  const onDelete = async () => {
    if (!contact) return;
    if (!(await confirm({ message: `Delete "${contact.name}"?`, confirmLabel: 'Delete', destructive: true }))) return;
    setDeleting(true);
    const { error } = await deleteSupportContact(supabase, contact.id);
    setDeleting(false);
    if (error) return void toast.error(friendlyError(error));
    toast.success('Deleted');
    reset();
    onDeleted();
  };

  const fp = (n: keyof SupportContactInput) => ({
    id: `support-${n}`,
    'aria-invalid': errors[n] ? true : undefined,
    'aria-describedby': errors[n] ? `support-${n}-error` : undefined,
    className: `input ${errors[n] ? 'border-error' : ''}`,
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col min-h-full">
      <div className="grid grid-cols-1 gap-4">
        <Field id="support-name" label="Full name (required)" error={errors.name?.message}>
          <input {...fp('name')} {...register('name')} placeholder="Support team" autoComplete="off" />
        </Field>
        <Field id="support-email" label="Email">
          <input {...fp('email')} {...register('email')} type="email" placeholder="support@event.com" />
        </Field>
        <Field id="support-phone" label="Phone">
          <input {...fp('phone')} {...register('phone')} placeholder="+254 700 000 000" inputMode="tel" />
        </Field>
        <Field id="support-contact_group" label="Group" hint="Contacts are grouped under this heading in the app.">
          <input {...fp('contact_group')} {...register('contact_group')} list="support-groups" placeholder="Registration" autoComplete="off" />
          <datalist id="support-groups">
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </Field>
        <div className="rounded-ui-md border border-outline-variant p-3 space-y-2">
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5 w-4 h-4 accent-primary"
              {...register('show_on_access_screen')}
              aria-describedby={errors.show_on_access_screen ? 'support-show_on_access_screen-error' : undefined}
            />
            <span>
              <span className="text-sm font-medium text-on-surface">Show on access screen (Contact Organizer)</span>
              <span className="block text-xs text-on-surface-variant">
                Who people reach when they tap Contact Organizer in the app because their email isn’t registered. One contact per event.
              </span>
            </span>
          </label>
          {errors.show_on_access_screen && (
            <p id="support-show_on_access_screen-error" className="text-xs text-error">
              {errors.show_on_access_screen.message}
            </p>
          )}
          {onAccess && (
            <p role="note" className="rounded-ui-md border border-status-warning-border bg-status-warning-bg text-status-warning-fg text-xs p-3 flex gap-2">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                public
              </span>
              <span>
                This contact’s name, phone, email and group become visible to anyone with the event’s link, before they sign in. Use a team or event line, not a
                personal number or a hotel desk.
                {accessContact && accessContact.id !== contact?.id && <> It will replace {accessContact.name}.</>}
              </span>
            </p>
          )}
        </div>
        <Field id="support-avatar_url" label="Avatar URL">
          <input {...fp('avatar_url')} {...register('avatar_url')} placeholder="https://…" />
        </Field>
        {avatar?.trim() && <Avatar name={name} avatarUrl={avatar} size={40} />}
      </div>
      <InspectorFooter busy={isSubmitting || deleting} saving={isSubmitting} isNew={isNew} saveLabel="Add contact" onCancel={onCancel} onDelete={onDelete} deleting={deleting} />
    </form>
  );
}
