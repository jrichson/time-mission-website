import { describe, expect, it } from 'vitest';
import seoRoutes from '../src/data/site/seo-routes.json';
import pageI18n from '../src/data/site/page-i18n.json';

// Semrush and most SEO tools flag titles over 70 characters as too long.
const MAX_TITLE_LENGTH = 70;

const routeTitles = Object.entries(seoRoutes as Record<string, { title?: string }>)
  .filter(([, route]) => typeof route.title === 'string')
  .map(([path, route]) => [path, route.title as string] as const);

function translationMaps(node: unknown, found: Record<string, string>[] = []) {
  if (!node || typeof node !== 'object') return found;
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key === 'translations' && value && typeof value === 'object') {
      for (const map of Object.values(value as Record<string, unknown>)) {
        if (map && typeof map === 'object') found.push(map as Record<string, string>);
      }
    } else {
      translationMaps(value, found);
    }
  }
  return found;
}

describe('page titles', () => {
  it.each(routeTitles)('%s has a title of at most 70 characters', (_path, title) => {
    expect([...title].length).toBeLessThanOrEqual(MAX_TITLE_LENGTH);
  });

  it('translated page titles stay within 70 characters', () => {
    const titles = new Set(routeTitles.map(([, title]) => title));
    const tooLong = translationMaps(pageI18n).flatMap((map) =>
      Object.entries(map)
        .filter(([english, translated]) => titles.has(english) && typeof translated === 'string')
        .filter(([, translated]) => [...translated].length > MAX_TITLE_LENGTH)
        .map(([, translated]) => `${[...translated].length}: ${translated}`),
    );
    expect(tooLong).toEqual([]);
  });
});
