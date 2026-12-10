import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');
const cmsRoot = path.join(root, 'cms');

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (['node_modules', '.next', 'media'].includes(entry.name)) return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx|js|mjs|cjs|json)$/.test(entry.name) ? [full] : [];
  });
}

describe('Railway CMS upload', () => {
  it('ignores only folders the CMS build never reads', () => {
    const ignored = fs.readFileSync(path.join(root, '.railwayignore'), 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'));
    expect(ignored).toEqual(['/assets/', '/tests/', '/.planning/', '/docs/']);
    expect(ignored.some((line) => line.includes('cms'))).toBe(false);
  });

  it('keeps every CMS relative import inside cms/', () => {
    const escaping = [];
    for (const file of sourceFiles(cmsRoot)) {
      const text = fs.readFileSync(file, 'utf8');
      for (const match of text.matchAll(/(?:from|import\(|require\()\s*['"](\.\.?\/[^'"]+)['"]/g)) {
        const target = path.resolve(path.dirname(file), match[1]);
        if (!target.startsWith(cmsRoot + path.sep)) escaping.push(`${path.relative(root, file)} -> ${match[1]}`);
      }
    }
    expect(escaping).toEqual([]);
  });
});
