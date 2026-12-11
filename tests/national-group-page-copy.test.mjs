import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// National group pages are shared by every venue, so their copy must not make a claim
// that is only true at one venue (adapted from Orland Park source copy).
const pages = ['team-building', 'date-night', 'family-gatherings', 'youth-groups', 'bus-tours'];
const venueOnlyClaims = [/orland/i, /chicago/i, /\(708\)/, /120 people/i, /1,000/, /free tour/i, /5\.0/, /⭐/];

describe('national group page copy', () => {
  it.each(pages)('%s makes no single-venue claim', (slug) => {
    const markup = fs.readFileSync(path.join(root, 'src', 'partials', `${slug}-main.frag.txt`), 'utf8');
    const copy = markup.replace(/<svg[\s\S]*?<\/svg>/g, '');
    for (const claim of venueOnlyClaims) {
      expect(copy, `${slug} matches ${claim}`).not.toMatch(claim);
    }
  });
});
