import { describe, expect, it } from 'vitest';
import { buildSteps, currentStepId, guidedDefault, guidedStorageKey, stepOf } from './steps';
import type { ReadinessReport, RuleResult } from '@/lib/readiness/types';

const r = (id: string, section: string | null, over: Partial<RuleResult> = {}): RuleResult => ({
  id, area: 'setup', severity: 'recommended', title: id, why: '', fix: section ? { section } : null, status: 'done', ...over,
});
const report = (results: RuleResult[], headline: ReadinessReport['headline'] = 'ready'): ReadinessReport => ({
  eventId: 'e', headline, areas: [], results, next: null, computedAt: '',
});

describe('guided build steps (048a)', () => {
  it('orders steps by the journey and hides steps without counted checks', () => {
    const steps = buildSteps(report([
      r('agenda', 'agenda', { area: 'programme', status: 'issue' }),
      r('basics', 'basics'),
      r('hero', 'hero'),
      r('opt', 'faqs', { area: 'content', severity: 'optional', status: 'issue' }),
    ], 'ready_with_warnings'));
    expect(steps.map((s) => s.id)).toEqual(['details', 'appearance', 'agenda', 'golive']);
    expect(steps.find((s) => s.id === 'agenda')).toMatchObject({ done: false, open: 1, total: 1 });
    expect(steps.find((s) => s.id === 'details')?.done).toBe(true);
  });

  it('maps merged pages: theme to App appearance, Planner agenda/production to Run of show', () => {
    expect(stepOf(r('t', 'theme'))).toBe('appearance');
    expect(stepOf(r('p', 'planner-production', { area: 'programme' }))).toBe('run');
    expect(stepOf(r('a', 'planner-agenda', { area: 'programme' }))).toBe('run');
  });

  it('puts content sections in Content and whole-event checks by area', () => {
    expect(stepOf(r('e', 'emergency', { area: 'content' }))).toBe('content');
    expect(stepOf(r('n', 'news', { area: 'content' }))).toBe('content');
    expect(stepOf(r('prov', 'dashboard', { area: 'setup' }))).toBe('details');
    expect(stepOf(r('x', null, { area: 'logistics' }))).toBe('logistics');
  });

  it('ignores checks that do not apply or cannot be read', () => {
    const steps = buildSteps(report([r('s', 'facilitators', { area: 'programme', status: 'not_available' }), r('n', 'agenda', { area: 'programme', status: 'not_applicable' })]));
    expect(steps).toEqual([]);
  });

  it('opens the worst open item first, else the step home', () => {
    const steps = buildSteps(report([
      r('faq', 'faqs', { area: 'content', status: 'issue' }),
      r('em', 'emergency', { area: 'content', status: 'issue', severity: 'blocking' }),
    ], 'not_ready'));
    const content = steps.find((s) => s.id === 'content')!;
    expect(content.page).toBe('emergency');
    expect(content.blocking).toBe(1);
    const done = buildSteps(report([r('b', 'basics'), r('prov', 'dashboard', { status: 'issue' })], 'not_ready'));
    expect(done.find((s) => s.id === 'details')!.page).toBe('basics');
  });

  it('Go-live is done when nothing is blocking', () => {
    expect(buildSteps(report([r('b', 'basics')], 'ready_with_warnings')).at(-1)).toMatchObject({ id: 'golive', done: true });
    expect(buildSteps(report([r('b', 'basics', { status: 'issue', severity: 'blocking' })], 'not_ready')).at(-1)).toMatchObject({ id: 'golive', done: false, blocking: 1 });
  });

  it('finds the current step for the page shown', () => {
    const steps = buildSteps(report([r('b', 'basics'), r('t', 'theme'), r('e', 'emergency', { area: 'content', status: 'issue' })], 'not_ready'));
    expect(currentStepId(steps, 'theme')).toBe('appearance');
    expect(currentStepId(steps, 'emergency')).toBe('content');
    expect(currentStepId(steps, 'faqs')).toBe('content');
    expect(stepOf(r('act', 'activities', { area: 'programme' }))).toBe('content');
    expect(currentStepId(steps, 'dashboard')).toBe('golive');
    expect(currentStepId(steps, 'files')).toBe('content');
    expect(currentStepId(steps, 'activity-log')).toBeNull();
  });

  it('defaults on only for the creator of an event that is not ready', () => {
    expect(guidedDefault({ isCreator: true, headline: 'not_ready' })).toBe(true);
    expect(guidedDefault({ isCreator: true, headline: 'ready' })).toBe(false);
    expect(guidedDefault({ isCreator: false, headline: 'not_ready' })).toBe(false);
    expect(guidedStorageKey('u', 'e')).toBe('bendie.guidedBuild.u.e');
  });
});
