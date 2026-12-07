import { describe, expect, it } from 'vitest';
import { buildEventDetailsProposal, buildFaqProposal, buildSpeakerProposal, finalItems, groundedShare, undoOpen } from './proposals';

const SPEAKERS = [
  { id: 's1', full_name: 'Leila Test', job_title: 'Head of Events', organization: 'Test Hospitality', bio: null, updated_at: '2026-12-01T00:00:00Z' },
  { id: 's2', full_name: 'Tom Test', job_title: 'CTO', organization: 'Pay Co', bio: 'Builds payments.', updated_at: '2026-12-01T00:00:00Z' },
];
const SOURCE = 'Leila runs events at Test Hospitality and has organised forty conferences across East Africa, focusing on sustainable venues.';

describe('059 proposals', () => {
  it('measures grounding on significant words', () => {
    expect(groundedShare('Leila has organised forty conferences across East Africa.', SOURCE)).toBe(1);
    expect(groundedShare('Leila won a Nobel prize for quantum chemistry research.', SOURCE)).toBeLessThan(0.6);
  });

  it('builds speaker changes by name, only changed and grounded fields', () => {
    const b = buildSpeakerProposal(
      SPEAKERS,
      [
        { name: 'leila test', bio: 'Leila has organised forty conferences across East Africa, focusing on sustainable venues.', job_title: 'Head of Events' },
        { name: 'Tom Test', bio: 'Tom won a Nobel prize for quantum chemistry research.' },
        { name: 'Invented Person', bio: 'x' },
      ],
      SOURCE
    );
    expect(b.items).toHaveLength(1);
    expect(b.items[0]).toMatchObject({ recordId: 's1', before: { bio: '' }, after: { bio: expect.stringContaining('forty conferences') }, version: '2026-12-01T00:00:00Z' });
    expect(b.items[0].after).not.toHaveProperty('job_title');
    expect(b.skipped).toEqual([
      'Tom Test: the bio isn’t based on text you gave, so it wasn’t proposed.',
      'Invented Person isn’t in Speakers.',
    ]);
  });

  it('builds new FAQs, skipping repeats and ungrounded ones', () => {
    const b = buildFaqProposal(
      [{ question: 'Is there Wi-Fi?' }],
      [
        { question: 'Is parking available?', answer: 'Yes, free parking on site for all attendees.' },
        { question: 'Is there wi-fi?', answer: 'Yes.' },
        { question: 'Is there a shuttle?', answer: 'A free shuttle runs from the airport every hour.' },
        { question: '', answer: 'No question' },
      ],
      'Parking: yes, free parking on site for all attendees.'
    );
    expect(b.items.map((i) => i.after.question)).toEqual(['Is parking available?']);
    expect(b.items[0].after.section).toBe('General');
    expect(b.skipped).toEqual(['“Is there wi-fi?” is already an FAQ.', '“Is there a shuttle?” isn’t based on text you gave, so it wasn’t proposed.']);
  });

  it('only proposes description and location for the event', () => {
    const ev = { id: 'e1', name: 'Summit', description: null, location: 'Nairobi', updated_at: 'v1' };
    const b = buildEventDetailsProposal(ev, { description: 'A forum for tourism leaders in Nairobi.', location: 'Nairobi', starts_at: '2027-01-01', status: 'published' }, 'A forum for tourism leaders in Nairobi.');
    expect(b.items).toHaveLength(1);
    expect(b.items[0].after).toEqual({ description: 'A forum for tourism leaders in Nairobi.' });
  });

  it('applies ticked items with edits limited to proposed fields', () => {
    const items = [
      { id: 'a', recordId: 's1', label: 'Leila', before: { bio: '' }, after: { bio: 'One' }, version: 'v' },
      { id: 'b', recordId: 's2', label: 'Tom', before: { bio: '' }, after: { bio: 'Two' }, version: 'v' },
    ];
    const f = finalItems('speakers', items, ['b'], { b: { bio: 'Two, edited', email: 'x@y.z' } });
    expect(f).toEqual([{ ...items[1], after: { bio: 'Two, edited' } }]);
    expect(finalItems('speakers', items, [], {})).toBeNull();
    expect(finalItems('faqs', [{ id: 'f', recordId: null, label: 'Q', before: {}, after: { section: 'General', question: 'Q?', answer: 'A' }, version: null }], undefined, { f: { answer: '' } })).toBeNull();
  });

  it('keeps undo open for 24 hours', () => {
    const now = Date.parse('2026-12-08T12:00:00Z');
    expect(undoOpen('2026-12-08T00:00:00Z', now)).toBe(true);
    expect(undoOpen('2026-12-07T11:00:00Z', now)).toBe(false);
    expect(undoOpen(null, now)).toBe(false);
  });

  it('matches a speaker by a unique part of the name, never an ambiguous one', () => {
    const b = buildSpeakerProposal(SPEAKERS, [{ name: 'Leila', job_title: 'Director of Events at Test Hospitality' }, { name: 'Test', bio: 'x' }], 'Leila is now Director of Events at Test Hospitality.');
    expect(b.items.map((i) => i.recordId)).toEqual(['s1']);
    expect(b.skipped).toEqual(['Test isn’t in Speakers.']);
  });

  it('accepts common field names and says when nothing changes', () => {
    const b = buildSpeakerProposal(SPEAKERS, [{ name: 'Leila Test', title: 'Director of Events' }, { name: 'Tom Test', organization: 'Pay Co' }], 'Leila is now Director of Events.');
    expect(b.items[0].after).toEqual({ job_title: 'Director of Events' });
    expect(b.skipped).toEqual(['Tom Test: nothing to change (no new bio, job title or organisation, or the same as now).']);
  });

  it('061: takes the bio from other field names models use', () => {
    const b = buildSpeakerProposal(SPEAKERS, [{ name: 'Leila Test', description: 'Leila has organised forty conferences across East Africa.' }], SOURCE);
    expect(b.items[0].after).toEqual({ bio: 'Leila has organised forty conferences across East Africa.' });
  });
});
