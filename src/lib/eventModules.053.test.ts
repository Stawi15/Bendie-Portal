import { describe, expect, it } from 'vitest';
import { hiddenOptionalModules, optionalModuleKeysForProducts } from './eventModules';

describe('hiddenOptionalModules (053)', () => {
  it('nothing chosen yet: nothing hidden', () => {
    expect(hiddenOptionalModules(['bendie'], null)).toEqual([]);
  });
  it('lists the optional pages a chosen set leaves out', () => {
    const all = optionalModuleKeysForProducts(['bendie']);
    const hidden = hiddenOptionalModules(['bendie'], ['faqs', 'news']);
    expect(hidden).not.toContain('faqs');
    expect(hidden).not.toContain('news');
    expect(hidden).toContain('games');
    expect(hidden.length).toBe(all.length - 2);
  });
  it('a product whose modules were never chosen hides nothing', () => {
    expect(hiddenOptionalModules(['planner'], ['faqs'])).toEqual([]);
  });
});
