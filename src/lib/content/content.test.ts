import { describe, expect, it } from 'vitest';
import { EMPTY_FAQ, faqPayload, matchesFaqSearch, parseFaqCsvRow, validateFaq, type Faq } from './faqs';
import { EMPTY_EXPO, expoPayload, matchesExpo, nextExpoInput, parseExpoCsvRow, validateExpo, type ExpoSpace } from './expo';
import { emptyNews, matchesNews, newsPayload, newsToInput, parseNewsCsvRow, validateNews, type NewsItem } from './news';
import {
  CONTACT_REQUIRED,
  EMPTY_EMERGENCY_CONTACT,
  SAVEABLE_CONTACT_TYPES,
  contactPayload,
  matchesContact,
  validateEmergencyContact,
  type EmergencyContact,
} from './emergency';

describe('FAQs', () => {
  it('validates in today’s order with today’s messages', () => {
    expect(validateFaq({ section: '', question: '', answer: '' })).toEqual({
      question: 'Question is required',
      answer: 'Answer is required',
      section: 'Section is required',
    });
    expect(validateFaq({ ...EMPTY_FAQ, question: 'q', answer: 'a' })).toEqual({});
  });
  it('trims the payload and searches question, answer and section', () => {
    expect(faqPayload({ section: ' Logistics ', question: ' Q ', answer: ' A ' })).toEqual({ section: 'Logistics', question: 'Q', answer: 'A' });
    const f: Faq = { id: '1', section: 'Logistics', question: 'Parking?', answer: 'Free', display_order: 0 };
    expect(matchesFaqSearch(f, 'logis')).toBe(true);
    expect(matchesFaqSearch(f, 'free')).toBe(true);
    expect(matchesFaqSearch(f, 'nope')).toBe(false);
  });
  it('CSV: section defaults to General; question and answer required', () => {
    expect(parseFaqCsvRow({ question: 'Q', answer: 'A' }, 0).data?.section).toBe('General');
    expect(parseFaqCsvRow({ section: 'X' }, 0).errors).toEqual(['question is required', 'answer is required']);
  });
});

describe('Expo', () => {
  it('requires a name; empties become null; All events clears event_id', () => {
    expect(validateExpo(EMPTY_EXPO)).toEqual({ name: 'Name is required' });
    const p = expoPayload({ ...EMPTY_EXPO, name: ' Co ', summary: ' ', is_global: true }, 'ev');
    expect(p).toMatchObject({ name: 'Co', summary: null, event_id: null, is_exhibitor: true, is_sponsor: false });
    expect(expoPayload({ ...EMPTY_EXPO, name: 'Co' }, 'ev').event_id).toBe('ev');
  });
  it('Save and add another keeps exhibitor/sponsor only', () => {
    expect(nextExpoInput({ ...EMPTY_EXPO, name: 'X', is_exhibitor: false, is_sponsor: true })).toEqual({ ...EMPTY_EXPO, is_exhibitor: false, is_sponsor: true });
  });
  it('filters by type and All events', () => {
    const s = (over: Partial<ExpoSpace>): ExpoSpace => ({ id: 'x', event_id: 'ev', name: 'Bank', summary: null, image_url: null, chips: [], intro: null, offering: null, contact_name: null, contact_email: null, contact_phone: null, is_exhibitor: true, is_sponsor: false, display_order: 0, ...over });
    expect(matchesExpo(s({}), '', { kind: 'sponsor', allEvents: false })).toBe(false);
    expect(matchesExpo(s({ is_sponsor: true }), 'ban', { kind: 'sponsor', allEvents: false })).toBe(true);
    expect(matchesExpo(s({}), '', { kind: '', allEvents: true })).toBe(false);
    expect(matchesExpo(s({ event_id: null }), '', { kind: '', allEvents: true })).toBe(true);
  });
  it('CSV: booleans, chips, email check and defaults', () => {
    const ok = parseExpoCsvRow({ name: 'A', chips: 'x, y', isSponsor: 'yes' }, 0);
    expect(ok.data).toMatchObject({ chips: ['x', 'y'], is_exhibitor: true, is_sponsor: true });
    expect(parseExpoCsvRow({ name: 'A', contactEmail: 'bad', isExhibitor: 'maybe' }, 0).errors).toEqual([
      'isExhibitor must be true or false',
      'contactEmail is not a valid email address',
    ]);
  });
});

describe('News', () => {
  it('requires a title; All events; read time parsed', () => {
    expect(validateNews(emptyNews('2027-03-01T10:30'))).toEqual({ title: 'Title is required' });
    const p = newsPayload({ ...emptyNews('2027-03-01T10:30'), title: 'T', read_time_minutes: '4', is_global: true }, 'ev');
    expect(p).toMatchObject({ title: 'T', read_time_minutes: 4, event_id: null, published_at: new Date('2027-03-01T10:30').toISOString() });
  });
  it('local-time round trip: opening and saving keeps the published time', () => {
    const item: NewsItem = { id: '1', event_id: 'ev', title: 'T', summary: null, body: null, themes: [], image_url: null, is_featured: false, registration_url: null, read_time_minutes: null, published_at: '2027-03-01T07:30:00.000Z' };
    expect(newsPayload(newsToInput(item), 'ev').published_at).toBe('2027-03-01T07:30:00.000Z');
  });
  it('filters by featured, All events and themes', () => {
    const n: NewsItem = { id: '1', event_id: null, title: 'Hello', summary: null, body: null, themes: ['AI'], image_url: null, is_featured: true, registration_url: null, read_time_minutes: null, published_at: '2027-01-01T00:00:00Z' };
    expect(matchesNews(n, 'ai', { featured: true, allEvents: true })).toBe(true);
    expect(matchesNews({ ...n, is_featured: false }, '', { featured: true, allEvents: false })).toBe(false);
  });
  it('CSV: featured boolean, read time, date', () => {
    expect(parseNewsCsvRow({ title: 'T', isFeatured: 'true', readTimeMinutes: '3', publishedAt: '2026-08-01' }, 0).data).toMatchObject({ is_featured: true, read_time_minutes: 3 });
    expect(parseNewsCsvRow({ title: '', readTimeMinutes: '-1', publishedAt: 'x' }, 0).errors).toEqual([
      'title is required',
      'readTimeMinutes must be a non-negative number',
      'publishedAt is not a recognizable date',
    ]);
  });
});

describe('Emergency', () => {
  it('name and phone required with today’s message', () => {
    expect(validateEmergencyContact(EMPTY_EMERGENCY_CONTACT)).toEqual({ name: CONTACT_REQUIRED, phone: CONTACT_REQUIRED });
    expect(contactPayload({ ...EMPTY_EMERGENCY_CONTACT, name: ' A ', phone: ' 1 ' })).toMatchObject({ name: 'A', phone: '1', location: null });
  });
  it('offers only the types the database accepts', () => {
    expect(SAVEABLE_CONTACT_TYPES).toEqual(['general', 'medical', 'security']);
  });
  it('search and type filter', () => {
    const c: EmergencyContact = { id: '1', name: 'Clinic', phone: '999', type: 'medical', description: null, location: 'Gate A', image_url: null, display_order: 0 };
    expect(matchesContact(c, 'gate', 'medical')).toBe(true);
    expect(matchesContact(c, '', 'security')).toBe(false);
  });
});
