import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Translations are written into pages with String.replace. A string replacement like `$1${value}$5`
// reads "$15" in a value as group 1 + "5", which broke the live "$15 per ticket" ticker (2026-12-11).
describe('translated text replacement', () => {
  it('never splices translated values into a $n replacement string', () => {
    const source = readFileSync(new URL('../scripts/finalize-site-profile.mjs', import.meta.url), 'utf8');
    expect(source).not.toMatch(/`\$1\$\{/);
  });

  it('a function replacement keeps "$15" intact', () => {
    const html = '<span data-i18n="k">old</span>';
    const value = '🎁 Holiday Bonus: $15 per ticket for 2027!';
    const pattern = /(<span data-i18n="k">)([\s\S]*?)(<\/span>)/;
    expect(html.replace(pattern, `$1${value}$3`)).not.toContain(value);
    expect(html.replace(pattern, (_m, open, _body, close) => `${open}${value}${close}`)).toBe(`<span data-i18n="k">${value}</span>`);
  });
});
