import { describe, expect, it } from 'vitest';
import { escapeCsvCell, unescapeCsvCell } from './csvSafe';

describe('067a CSV escaping (FR-022)', () => {
  it('prefixes text that would run as a formula', () => {
    expect(escapeCsvCell('=HYPERLINK("x")')).toBe(`'=HYPERLINK("x")`);
    expect(escapeCsvCell('+cmd|calc')).toBe(`'+cmd|calc`);
    expect(escapeCsvCell('-2+3+cmd')).toBe(`'-2+3+cmd`);
    expect(escapeCsvCell('@SUM(1)')).toBe(`'@SUM(1)`);
    expect(escapeCsvCell('\t=1')).toBe(`'\t=1`);
    expect(escapeCsvCell('+254 700')).toBe(`'+254 700`);
  });
  it('keeps numbers and ordinary text', () => {
    expect(escapeCsvCell(-12)).toBe('-12');
    expect(escapeCsvCell('-12.5')).toBe('-12.5');
    expect(escapeCsvCell('Jane')).toBe('Jane');
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell('a=b')).toBe('a=b');
  });
  it('round-trips through our own import', () => {
    for (const v of ['=1+1', '+254 700', '@x', 'Jane', "it's", "'quoted"]) expect(unescapeCsvCell(escapeCsvCell(v))).toBe(v);
  });
});
