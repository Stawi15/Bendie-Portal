import { describe, expect, it } from 'vitest';
import { classifyHeading } from './sensitiveColumns';

describe('067a sensitive headings (SC-002)', () => {
  it('locks out identity, diet, gender, emergency and health headings', () => {
    for (const h of [
      'Passport No', 'passport_number', 'PassportNumber', 'National ID', 'ID number', 'ID', 'KRA PIN', 'DOB', 'Date of birth',
      'Dietary requirements', 'Diet', 'Allergies', 'Food allergy', 'Halal?', 'Gender', 'Sex', 'Emergency contact',
      'Emergency phone', 'Next of kin', 'NOK', 'ICE', 'Medical conditions', 'Health notes', 'Disability', 'Medication',
      'Kitambulisho', 'Pasipoti', 'Jinsia', 'Mzio', 'Chakula maalum', 'Dharura', 'Matibabu', 'Tarehe ya kuzaliwa',
    ]) expect(classifyHeading(h), h).toBe('sensitive');
  });

  it('marks contact headings for masking', () => {
    for (const h of ['Email', 'E-mail address', 'Phone', 'Mobile number', 'Tel', 'WhatsApp', 'Simu', 'Barua pepe']) expect(classifyHeading(h), h).toBe('contact');
  });

  it('leaves ordinary headings shared', () => {
    for (const h of ['Full name', 'Company', 'Job title', 'Arrival date', 'Session', 'Room', 'Guest ID', 'Ticket type', '']) expect(classifyHeading(h), h).toBe('normal');
  });
});
