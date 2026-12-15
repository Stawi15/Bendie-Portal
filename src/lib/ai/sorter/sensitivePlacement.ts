/**
 * Feature 067c — sensitive sheet columns the browser places itself (FR-012a, research R8). Pure.
 *
 * The participant import has passport, dietary and gender fields. A sheet column whose heading
 * names one of them is placed there by the browser from the heading alone: the AI never sees
 * the column or its values. Every other sensitive heading (emergency contacts, medical, date of
 * birth…) stays out ("Not imported").
 */
import { classifyHeading, normaliseHeading } from '../sensitiveColumns';

export type SensitiveParticipantField = 'passport' | 'dietaryRequirements' | 'gender';

const RULES: Array<[SensitiveParticipantField, RegExp]> = [
  ['passport', /\bpassports?\b|\bnational id\b|\bid (no|nr|num|number|card|doc|document)\b|^id$|\bidentity\b|\bidentification\b|\bpasipoti\b|\bkitambulisho\b/],
  ['dietaryRequirements', /\bdiet(ary)?\b|\ballerg(y|ies|ic)\b|\bfood (needs|requirements|restrictions|preferences)\b|\bmeal (preference|preferences|choice|requirements?)\b|\bhalal\b|\bkosher\b|\bvegetarian\b|\bvegan\b|\bchakula maalum\b|\bmzio\b/],
  ['gender', /\bgender\b|^sex$|\bsex\b|\bjinsia\b/],
];

/** The participant field a sensitive heading maps to, or null (also for headings that aren't sensitive). */
export function sensitiveField(heading: string): SensitiveParticipantField | null {
  if (classifyHeading(heading) !== 'sensitive') return null;
  const h = normaliseHeading(heading);
  if (/\bemergency\b|\bnext of kin\b|\bmedic|\bhealth\b|\bcondition|\bdharura\b|\bafya\b|\bbirth|\bdob\b|\bvisa\b|\bdriv/.test(h)) return null;
  return RULES.find(([, re]) => re.test(h))?.[0] ?? null;
}
