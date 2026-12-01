import { describe, expect, it } from 'vitest';
import { nextOrder, reorderWithin } from './order';

const r = (id: string, display_order: number, section = 'A') => ({ id, display_order, section });

describe('reorderWithin', () => {
  it('swaps with the neighbour and writes only changed rows', () => {
    expect(reorderWithin([r('a', 0), r('b', 1), r('c', 2)], 'c', 'up')).toEqual([
      { id: 'c', display_order: 1 },
      { id: 'b', display_order: 2 },
    ]);
  });
  it('does nothing at the ends', () => {
    expect(reorderWithin([r('a', 0), r('b', 1)], 'a', 'up')).toEqual([]);
    expect(reorderWithin([r('a', 0), r('b', 1)], 'b', 'down')).toEqual([]);
  });
  it('tidies ties and gaps into 0, 1, 2…', () => {
    expect(reorderWithin([r('a', 5), r('b', 5), r('c', 9)], 'a', 'down')).toEqual([
      { id: 'b', display_order: 0 },
      { id: 'a', display_order: 1 },
      { id: 'c', display_order: 2 },
    ]);
  });
  it('stays inside the row’s section', () => {
    const rows = [r('a', 0, 'A'), r('x', 0, 'B'), r('b', 1, 'A'), r('y', 1, 'B')];
    expect(reorderWithin(rows, 'b', 'up', (x) => x.section)).toEqual([
      { id: 'b', display_order: 0 },
      { id: 'a', display_order: 1 },
    ]);
  });
  it('new rows go to the end', () => {
    expect(nextOrder([r('a', 0), r('b', 7)])).toBe(8);
    expect(nextOrder([])).toBe(0);
  });
});
