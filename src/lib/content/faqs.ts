/**
 * Feature 035 — FAQs domain module (both layouts). Caller's client, RLS; today's
 * fields, messages, CSV columns and parser (moved verbatim from the FAQs page).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { getField, type ColumnSpec, type RowResult } from '../csvImport';

export type Faq = { id: string; section: string; question: string; answer: string; display_order: number };
export type FaqInput = { section: string; question: string; answer: string };
export const EMPTY_FAQ: FaqInput = { section: 'General', question: '', answer: '' };
export const SUGGESTED_SECTIONS = ['General', 'Logistics', 'Content', 'Catering', 'Accommodation', 'Registration'];

/** Today's messages (the current layout shows them as toasts, in this order). */
export function validateFaq(f: FaqInput): Partial<Record<keyof FaqInput, string>> {
  const e: Partial<Record<keyof FaqInput, string>> = {};
  if (!f.question.trim()) e.question = 'Question is required';
  if (!f.answer.trim()) e.answer = 'Answer is required';
  if (!f.section.trim()) e.section = 'Section is required';
  return e;
}

export const faqPayload = (f: FaqInput) => ({ section: f.section.trim(), question: f.question.trim(), answer: f.answer.trim() });

export const listFaqs = (client: SupabaseClient, eventId: string) =>
  client.from('faqs').select('id,section,question,answer,display_order').eq('event_id', eventId).order('section').order('display_order');

export const createFaq = (client: SupabaseClient, eventId: string, f: FaqInput, displayOrder: number) =>
  client.from('faqs').insert({ ...faqPayload(f), display_order: displayOrder, event_id: eventId }).select('id').single();

/** `displayOrder` only when the caller edits it (the current layout's number field). */
export const updateFaq = (client: SupabaseClient, id: string, f: FaqInput, displayOrder?: number) =>
  client.from('faqs').update({ ...faqPayload(f), ...(displayOrder === undefined ? {} : { display_order: displayOrder }) }).eq('id', id).select('id');

export const deleteFaq = (client: SupabaseClient, id: string) => client.from('faqs').delete().eq('id', id);

export const faqSections = (faqs: Faq[]) => Array.from(new Set(faqs.map((f) => f.section)));

export function matchesFaqSearch(f: Faq, query: string) {
  const q = query.trim().toLowerCase();
  return !q || f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q) || f.section.toLowerCase().includes(q);
}

// ─── Spreadsheet import (verbatim) ──────────────────────────────────────────

export type FaqCsvRow = { rowIndex: number; section: string; question: string; answer: string };

export const FAQ_CSV_COLUMNS: ColumnSpec[] = [
  { key: 'section', label: 'Section' },
  { key: 'question', label: 'Question', required: true },
  { key: 'answer', label: 'Answer', required: true },
];

export const FAQ_CSV_SAMPLES: Record<string, string>[] = [
  { section: 'Logistics', question: 'What is the dress code?', answer: 'Smart casual is recommended for all sessions.' },
  { section: 'Logistics', question: 'Is parking available?', answer: 'Yes, free parking is available on-site.' },
  { section: 'Registration', question: 'Can I bring a guest?', answer: 'Guests must register separately in advance.' },
];

export function parseFaqCsvRow(raw: Record<string, string>, rowIndex: number): RowResult<FaqCsvRow> {
  const errors: string[] = [];
  const question = getField(raw, 'question');
  if (!question) errors.push('question is required');
  const answer = getField(raw, 'answer');
  if (!answer) errors.push('answer is required');
  const data: FaqCsvRow = { rowIndex, section: getField(raw, 'section') || 'General', question, answer };
  return { rowIndex, raw, data: errors.length === 0 ? data : undefined, errors };
}

/** Today's import: appended to the row's section (count in section + row index). */
export async function importFaqRow(client: SupabaseClient, eventId: string, row: FaqCsvRow, faqs: Faq[]) {
  const { rowIndex, ...rest } = row;
  const existingCount = faqs.filter((f) => f.section === rest.section).length;
  const { error } = await client.from('faqs').insert({ event_id: eventId, ...rest, display_order: existingCount + rowIndex });
  return { error: error?.message };
}
