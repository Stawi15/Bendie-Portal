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
  EMPTY_FAQ,
  SUGGESTED_SECTIONS,
  createFaq,
  deleteFaq,
  updateFaq,
  validateFaq,
  type Faq,
  type FaqInput,
} from '@/lib/content/faqs';

/* Feature 035 — FAQ inspector (Studio 2.0): section (with suggestions), question
 * and answer; new FAQs go to the end of their section; edits keep the order. */

const resolver = resolverFrom<FaqInput>(validateFaq);

export function FaqInspector({
  eventId,
  faq,
  faqs,
  defaultSection,
  onSaved,
  onDeleted,
  onCancel,
}: {
  eventId: string;
  faq: Faq | null;
  faqs: Faq[];
  defaultSection?: string;
  onSaved: (id: string, wasNew: boolean) => Promise<void> | void;
  onDeleted: () => void;
  onCancel: () => void;
}) {
  const confirm = useConfirm();
  const isNew = faq === null;
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FaqInput>({
    defaultValues: faq ? { section: faq.section, question: faq.question, answer: faq.answer } : { ...EMPTY_FAQ, section: defaultSection ?? 'General' },
    resolver,
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });
  const [deleting, setDeleting] = useState(false);
  useDirtyGuard(isDirty && !isSubmitting);

  const sections = Array.from(new Set([...faqs.map((f) => f.section), ...SUGGESTED_SECTIONS]));

  const onSubmit = handleSubmit(async (values) => {
    if (isNew) {
      const order = nextOrder(faqs.filter((f) => f.section === values.section.trim()));
      const { data, error } = await createFaq(supabase, eventId, values, order);
      if (error || !data) return void toast.error(friendlyError(error ?? { message: '' }, 'We couldn’t add this FAQ. Try again.'));
      toast.success('FAQ added');
      reset(values);
      await onSaved(data.id, true);
    } else {
      const { data, error } = await updateFaq(supabase, faq.id, values);
      if (error || !data?.length) return void toast.error(error ? friendlyError(error) : 'You don’t have permission to change this FAQ.');
      toast.success('FAQ updated');
      reset(values);
      await onSaved(faq.id, false);
    }
  });

  const onDelete = async () => {
    if (!faq) return;
    if (!(await confirm({ message: `Delete this FAQ?\n"${faq.question}"`, confirmLabel: 'Delete', destructive: true }))) return;
    setDeleting(true);
    const { error } = await deleteFaq(supabase, faq.id);
    setDeleting(false);
    if (error) return void toast.error(friendlyError(error));
    toast.success('Deleted');
    reset();
    onDeleted();
  };

  const fp = (name: keyof FaqInput) => ({
    id: `faq-${name}`,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `faq-${name}-error` : undefined,
    className: `input ${errors[name] ? 'border-error' : ''}`,
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col min-h-full">
      <div className="grid grid-cols-1 gap-4">
        <Field id="faq-section" label="Section (required)" error={errors.section?.message} hint="The heading this question appears under in the app’s Help screen.">
          <input {...fp('section')} {...register('section')} list="faq-section-suggestions" placeholder="General" autoComplete="off" />
          <datalist id="faq-section-suggestions">
            {sections.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </Field>
        <Field id="faq-question" label="Question (required)" error={errors.question?.message}>
          <input {...fp('question')} {...register('question')} placeholder="What is the dress code?" autoComplete="off" />
        </Field>
        <Field id="faq-answer" label="Answer (required)" error={errors.answer?.message}>
          <textarea
            {...fp('answer')}
            {...register('answer')}
            className={`${fp('answer').className} h-40 resize-y`}
            placeholder="Smart casual is recommended…"
            data-gramm="false"
            data-gramm_editor="false"
            data-enable-grammarly="false"
          />
        </Field>
      </div>
      <InspectorFooter
        busy={isSubmitting || deleting}
        saving={isSubmitting}
        isNew={isNew}
        saveLabel="Add FAQ"
        onCancel={onCancel}
        onDelete={onDelete}
        deleting={deleting}
      />
    </form>
  );
}
