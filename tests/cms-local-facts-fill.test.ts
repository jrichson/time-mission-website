import { describe, expect, it } from 'vitest';

import { LANDMARK_MAX_LENGTH, MAX_NEARBY_TOWNS, factLanguagesFor, factMaxLength } from '../cms/lib/local-facts.js';
import { LOCAL_FACTS_FILL } from '../cms/migration-data/20261207_local_facts_fill';
import { LOCAL_FACTS_SNAPSHOT } from '../cms/migration-data/20261205_local_facts_snapshot';

const FACTS = ['where', 'parking', 'transit', 'goodFor', 'localTip'] as const;

describe('local facts fill', () => {
  it('covers known venues once and leaves Manassas alone', () => {
    const slugs = LOCAL_FACTS_FILL.map((v) => v.locationSlug);
    const known = new Set(LOCAL_FACTS_SNAPSHOT.map((v) => v.locationSlug));
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(known.has(slug)).toBe(true);
    expect(slugs).not.toContain('manassas');
  });

  it('keeps every fact within the CMS limits and translated for its site', () => {
    for (const venue of LOCAL_FACTS_FILL) {
      if (venue.landmark) expect(venue.landmark.length).toBeLessThanOrEqual(LANDMARK_MAX_LENGTH);
      expect((venue.nearbyTowns ?? []).length).toBeLessThanOrEqual(MAX_NEARBY_TOWNS);
      for (const fact of FACTS) {
        const text = venue[fact];
        if (!text) continue;
        for (const lang of ['en', ...factLanguagesFor(venue.locationSlug)] as const) {
          const value = text[lang as keyof typeof text];
          expect(value, `${venue.locationSlug} ${fact} ${lang}`).toBeTruthy();
          expect(value!.length, `${venue.locationSlug} ${fact} ${lang}`).toBeLessThanOrEqual(factMaxLength(fact, lang));
          expect(value).not.toMatch(/[<>]/);
        }
      }
    }
  });
});
