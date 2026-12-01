import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { factLanguagesFor } from '../cms/lib/local-facts.js';
import { factTranslations, missingFactTranslations } from '../scripts/lib/local-facts.mjs';
import { describeMissing, untranslatedLocalFacts } from '../scripts/check-local-fact-translations.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const manassas = {
  slug: 'manassas',
  facts: { parking: 'Parking is free.', localTip: 'Try the food court.' },
  translations: { es: { parking: 'El estacionamiento es gratis.' } },
};
const antwerp = { slug: 'antwerp', facts: { parking: 'Parking in the garage.' }, translations: {} };

describe('local fact translations at release', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists each fact missing a translation in its site languages', () => {
    const missing = missingFactTranslations([manassas, antwerp], factLanguagesFor, { es: {}, nl: {}, fr: {} });
    expect(missing).toEqual([
      { slug: 'manassas', field: 'localTip', locale: 'es', english: 'Try the food court.' },
      { slug: 'antwerp', field: 'parking', locale: 'nl', english: 'Parking in the garage.' },
      { slug: 'antwerp', field: 'parking', locale: 'fr', english: 'Parking in the garage.' },
      { slug: 'antwerp', field: 'parking', locale: 'es', english: 'Parking in the garage.' },
    ]);
  });

  it('counts the release catalog as translated', () => {
    const catalog = { es: { 'Try the food court.': 'Prueba la zona de comidas.' }, nl: {}, fr: {} };
    expect(missingFactTranslations([manassas], factLanguagesFor, catalog)).toEqual([]);
  });

  it('uses the catalog on the page, with a CMS translation winning', () => {
    const catalog = {
      es: { 'Try the food court.': 'Prueba la zona de comidas.', 'Parking is free.': 'IGNORED' },
    };
    const { map } = factTranslations([{ name: 'Time Mission Manassas', venueFacts: manassas }], 'es', catalog);
    expect(map.get('Try the food court.')).toBe('Prueba la zona de comidas.');
    expect(map.get('Parking is free.')).toBe('El estacionamiento es gratis.');
  });

  it('reads approved facts from the CMS and treats a CMS without local facts as nothing to do', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ docs: [{ locationSlug: 'antwerp', parking: { text: 'Parking in the garage.' }, published: true }] })));
    const missing = await untranslatedLocalFacts('https://cms.example');
    expect(missing.map((item) => item.locale)).toEqual(['nl', 'fr', 'es']);
    expect(describeMissing(missing)).toContain('antwerp parking (nl): Parking in the garage.');

    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
    expect(await untranslatedLocalFacts('https://cms.example')).toEqual([]);
  });

  it('stops a release on missing translations unless --allow-untranslated', () => {
    const release = fs.readFileSync(path.join(root, 'scripts/release.mjs'), 'utf8');
    expect(release).toContain('if (!verifyOnly) await checkLocalFactTranslations();');
    expect(release).toContain("process.argv.includes('--allow-untranslated')");
  });

  it('ships an empty-or-valid catalog keyed by locale', () => {
    const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/data/site/local-facts-translations.json'), 'utf8'));
    for (const locale of ['es', 'nl', 'fr']) expect(typeof catalog[locale]).toBe('object');
  });
});
