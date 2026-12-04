import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** The icon font's @import only works as the first CSS rule (see src/app/icon-font.css). */
describe('icon font loading', () => {
  it('icon-font.css is the first import of the root layout', () => {
    const firstImport = readFileSync('src/app/layout.tsx', 'utf8').split('\n').find((l) => l.startsWith('import '));
    expect(firstImport).toBe("import './icon-font.css';");
  });
  it('icon-font.css holds only the layered @import (no rules before it)', () => {
    const css = readFileSync('src/app/icon-font.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').trim();
    expect(css).toMatch(/^@import url\('https:\/\/fonts\.googleapis\.com\/css2\?family=Material\+Symbols\+Outlined[^']*'\) layer\(icon-font\);$/);
  });
});
