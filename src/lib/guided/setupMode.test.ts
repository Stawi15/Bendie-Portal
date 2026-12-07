import { describe, expect, it } from 'vitest';
import { buildSteps } from './steps';
import { STEP_SUGGESTIONS, journeyFinished, stepIssues, stepPosition } from './setupMode';
import type { ReadinessReport, RuleResult } from '@/lib/readiness/types';

const r = (id: string, section: string | null, over: Partial<RuleResult> = {}): RuleResult => ({
  id, area: 'setup', severity: 'recommended', title: id, why: '', fix: section ? { section } : null, status: 'done', ...over,
});
const report = (results: RuleResult[], headline: ReadinessReport['headline'] = 'ready'): ReadinessReport => ({
  eventId: 'e', headline, areas: [], results, next: null, computedAt: '',
});

describe('setup mode (060)', () => {
  const rep = report(
    [
      r('basics', 'basics'),
      r('bio', 'facilitators', { area: 'programme', status: 'issue', title: '3 speakers without a bio' }),
      r('photo', 'facilitators', { area: 'programme', status: 'issue', severity: 'warning', title: '2 speakers without a photo' }),
      r('extra', 'facilitators', { area: 'programme', status: 'issue', title: 'extra' }),
      r('access', 'members', { area: 'people', status: 'issue', severity: 'blocking', title: 'Nobody can use the app yet' }),
    ],
    'not_ready'
  );
  const steps = buildSteps(rep);

  it('places the page’s step in the journey with its neighbours', () => {
    const p = stepPosition(steps, 'speakers');
    expect(p).toMatchObject({ index: 2, total: steps.length });
    expect(p?.previous?.id).toBe('details');
    expect(p?.next?.id).toBe('access');
    expect(stepPosition(steps, null)).toBeNull();
    expect(stepPosition(steps, 'run')).toBeNull();
  });

  it('lists the step’s open items worst first, at most two', () => {
    expect(stepIssues(rep, 'speakers').map((x) => x.title)).toEqual(['2 speakers without a photo', '3 speakers without a bio']);
    expect(stepIssues(rep, 'details')).toEqual([]);
    expect(stepIssues(rep, 'golive').map((x) => x.title)).toEqual(['Nobody can use the app yet']);
    expect(stepIssues(null, 'speakers')).toEqual([]);
  });

  it('offers proposal suggestions that leave room for the organiser’s text', () => {
    for (const list of Object.values(STEP_SUGGESTIONS)) for (const s of list ?? []) if (s.kind === 'proposal') expect(s.prompt.endsWith('\n')).toBe(true);
  });

  it('finishes only when every step is done and the event isn’t blocked', () => {
    expect(journeyFinished(steps, rep)).toBeNull();
    const done = report([r('basics', 'basics'), r('bio', 'facilitators', { area: 'programme' })], 'ready_with_warnings');
    expect(journeyFinished(buildSteps(done), done)).toBe('ready_with_warnings');
    expect(journeyFinished([], done)).toBeNull();
  });
});
