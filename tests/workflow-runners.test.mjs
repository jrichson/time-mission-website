import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, '.github/workflows');

// ubuntu-latest moved to 26.04, which this Playwright version does not
// support, so every browser job failed before running. Pin the runner.
describe('GitHub Actions runners', () => {
  it('pins every Linux job to a release Playwright supports', () => {
    for (const file of fs.readdirSync(dir).filter((name) => /\.ya?ml$/.test(name))) {
      const text = fs.readFileSync(path.join(dir, file), 'utf8');
      expect(text, file).not.toMatch(/runs-on:\s*ubuntu-latest/);
    }
  });
});
