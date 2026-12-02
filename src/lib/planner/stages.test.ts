import { describe, expect, it } from 'vitest';
import { countDone, matchesChecklist, matchesVendor } from './stages';

const v = { category: 'AV', description: 'Projector', notes: 'spare bulb', isPacked: true, isLoaded: false, isOnSite: false };
const c = { category: 'Signage', itemName: 'Banner', notes: null, ownerName: 'Sam', isSourced: false, isOnSite: false };

describe('stage tables (044b)', () => {
  it('vendor search and stage filters', () => {
    expect(matchesVendor(v, 'bulb', 'all')).toBe(true);
    expect(matchesVendor(v, 'av', 'all')).toBe(true);
    expect(matchesVendor(v, '', 'not_packed')).toBe(false);
    expect(matchesVendor(v, '', 'not_loaded')).toBe(true);
  });
  it('checklist search (incl. owner) and filters', () => {
    expect(matchesChecklist(c, 'sam', 'all')).toBe(true);
    expect(matchesChecklist(c, '', 'not_sourced')).toBe(true);
    expect(matchesChecklist({ ...c, isOnSite: true }, '', 'not_on_site')).toBe(false);
  });
  it('counts done', () => {
    expect(countDone([v, { ...v, isPacked: false }], (x) => x.isPacked)).toEqual({ done: 1, total: 2 });
  });
});
