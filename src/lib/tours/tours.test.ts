import { describe, expect, it } from 'vitest';
import { TOURS, chapterFor, isEventPage, markChapterDone, markSkipped, nextAutoChapter, parseTourState, resetTour, tourById, type TourState } from './tours';

const EV = '/portal/events/5e5e0000-0000-4000-8000-0000000000e1';

describe('guided tours (065)', () => {
  it('tells event pages from organisation pages', () => {
    expect(isEventPage(`${EV}/dashboard`)).toBe(true);
    expect(isEventPage(`${EV}/agenda/`)).toBe(true);
    expect(isEventPage('/portal/events')).toBe(false);
    expect(isEventPage('/portal')).toBe(false);
  });

  it('picks the Studio 2.0 chapter for the page', () => {
    const t = tourById('studio2');
    expect(chapterFor(t, '/portal')?.id).toBe('org');
    expect(chapterFor(t, '/portal/people')?.id).toBe('org');
    expect(chapterFor(t, `${EV}/agenda`)?.id).toBe('event');
    expect(chapterFor(t, '/portal/admin/organisations')).toBeNull();
  });

  it('starts the Studio 2.0 tour first, then the platform tour for platform admins only', () => {
    expect(nextAutoChapter({}, '/portal', true)?.tour.id).toBe('studio2');
    const seen = markChapterDone({}, 'studio2', 'org');
    expect(nextAutoChapter(seen, '/portal', false)).toBeNull();
    expect(nextAutoChapter(seen, '/portal', true)).toMatchObject({ tour: { id: 'platform' }, chapter: { id: 'sidebar' } });
    expect(nextAutoChapter(seen, `${EV}/dashboard`, true)).toMatchObject({ tour: { id: 'studio2' }, chapter: { id: 'event' } });
  });

  it('never starts a skipped tour on its own; a replay resets it', () => {
    let s: TourState = markSkipped({}, 'studio2');
    expect(nextAutoChapter(s, '/portal', false)).toBeNull();
    // Skipping the Studio 2.0 tour still lets the platform tour follow.
    expect(nextAutoChapter(s, '/portal', true)?.tour.id).toBe('platform');
    s = resetTour(s, 'studio2');
    expect(nextAutoChapter(s, '/portal', false)?.chapter.id).toBe('org');
  });

  it('walks the platform chapters page by page', () => {
    let s = markChapterDone(markChapterDone({}, 'studio2', 'org'), 'platform', 'sidebar');
    expect(nextAutoChapter(s, '/portal/admin/organisations', true)?.chapter.id).toBe('organisations');
    expect(nextAutoChapter(s, '/portal/admin/organisations/abc', true)?.chapter.id).toBe('organisation');
    s = markChapterDone(s, 'platform', 'organisations');
    expect(nextAutoChapter(s, '/portal/admin/organisations', true)).toBeNull();
  });

  it('marks a chapter once, and reads stored state safely', () => {
    const s = markChapterDone(markChapterDone({}, 'studio2', 'org'), 'studio2', 'org');
    expect(s.studio2?.done).toEqual(['org']);
    expect(parseTourState(null)).toEqual({});
    expect(parseTourState('not json')).toEqual({});
    expect(parseTourState('{"studio2":{"done":["org"]}}')).toEqual({ studio2: { done: ['org'] } });
  });

  it('keeps every step short and in sentence case', () => {
    for (const tour of TOURS)
      for (const ch of tour.chapters)
        for (const step of ch.steps) {
          expect(step.title.length).toBeLessThanOrEqual(45);
          expect(step.body.length).toBeLessThanOrEqual(170);
          expect(step.title).not.toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+ [A-Z]/); // not Title Case
        }
  });
});
