import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { LocalFacts } from '../cms/collections/LocalFacts.js';
import { REVIEW_BLOCKING_COLLECTIONS } from '../cms/lib/cms-deploy-gate.js';
import { cmsPathFor, noticeTitle } from '../cms/lib/cms-notify.js';
import {
  TEXT_FACTS,
  factLanguagesFor,
  factMaxLength,
  missingFactTranslations,
  normalizeLocalFacts,
} from '../cms/lib/local-facts.js';
import { factKey, factsChanged, factsDataFromForm, parseTowns } from '../cms/lib/local-facts-form';
import { REVIEW_COLLECTIONS, diffDocs, docTitle, isVenueRecordCollection } from '../cms/lib/review-diff';
import { venueManagerCan } from '../cms/lib/venue-scope.js';
import { LOCAL_FACTS_SNAPSHOT } from '../cms/migration-data/20261205_local_facts_snapshot';
import {
  applyLocalFacts,
  factTranslations,
  localizeFactCopy,
  repoLocalFacts,
} from '../scripts/lib/local-facts.mjs';
import { localBusinessNode } from '../src/lib/schema/localBusiness';
import { venueFactFaqItems, venueFactsSectionHtml, withVenueFactsSection } from '../src/lib/venue-facts';
import { locationFaqItemsHtml, locationPageFaqItems } from '../src/lib/location-page-copy';
import type { LocationRecord } from '../src/data/locations';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoLocations = JSON.parse(fs.readFileSync(path.join(root, 'data/locations.json'), 'utf8')).locations;
const pageI18n = JSON.parse(fs.readFileSync(path.join(root, 'src/data/site/page-i18n.json'), 'utf8'));

const admin = { collection: 'users', id: 1, role: 'admin' };
const editor = { collection: 'users', id: 3, role: 'editor' };
const manager = { collection: 'users', id: 7, role: 'venue_manager', venues: ['manassas'] };
const managerOn = { ...manager, canEditLocalFacts: true };

const access = LocalFacts.access as Record<string, (args: unknown) => unknown>;
const hooks = LocalFacts.hooks as { beforeChange: Array<(args: unknown) => unknown> };
const guard = hooks.beforeChange[hooks.beforeChange.length - 1];

function form(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.append(key, value);
  return data;
}

function esByLocale() {
  const byLocale: Record<string, Record<string, string>> = {};
  for (const locale of ['es', 'nl', 'fr']) {
    byLocale[locale] = {
      ...(pageI18n.translations?.[locale] || {}),
      ...(pageI18n._profiles?.us?.translations?.[locale] || {}),
      ...(pageI18n._profiles?.eu?.translations?.[locale] || {}),
    };
  }
  return byLocale;
}

describe('local facts collection access', () => {
  it('lets admins and editors change any venue, and only admins add or remove records', () => {
    expect(access.update({ req: { user: admin } })).toBe(true);
    expect(access.update({ req: { user: editor } })).toBe(true);
    expect(access.create({ req: { user: admin } })).toBe(true);
    expect(access.create({ req: { user: editor } })).toBe(false);
    expect(access.delete({ req: { user: editor } })).toBe(false);
  });

  it('is off for venue managers until the owner switches it on, then limited to their venues', () => {
    expect(venueManagerCan(manager, 'localFacts')).toBe(false);
    expect(access.update({ req: { user: manager } })).toBe(false);
    expect(access.admin({ req: { user: manager } })).toBe(false);
    expect(access.update({ req: { user: managerOn } })).toEqual({ locationSlug: { in: ['manassas'] } });
    expect(access.create({ req: { user: managerOn } })).toBe(false);
    expect(access.delete({ req: { user: managerOn } })).toBe(false);
  });

  it('shows anonymous readers (the site build) only approved records', () => {
    expect(access.read({ req: { user: null } })).toEqual({ published: { equals: true } });
  });

  it('flags a venue manager save for review and keeps it on their venue', () => {
    const stored = { locationSlug: 'manassas', published: true };
    expect(guard({ data: { parking: { text: 'Free' } }, operation: 'update', originalDoc: stored, req: { user: managerOn } })).toEqual({
      needsReview: true,
      parking: { text: 'Free' },
    });
    expect(() =>
      guard({ data: {}, operation: 'update', originalDoc: { locationSlug: 'houston' }, req: { user: managerOn } }),
    ).toThrow(/assigned to you/);
    expect(guard({ data: { landmark: 'X' }, operation: 'update', originalDoc: stored, req: { user: editor } })).toEqual({
      landmark: 'X',
    });
  });

  it('keeps Approved out of venue managers’ hands', () => {
    const published = LocalFacts.fields.find((field: { name?: string }) => field.name === 'published') as {
      access: { update: (args: unknown) => boolean };
    };
    expect(published.access.update({ req: { user: managerOn } })).toBe(false);
    expect(published.access.update({ req: { user: editor } })).toBe(true);
  });

  it('is part of review, the deploy gate and notifications like venue hours', () => {
    expect(REVIEW_COLLECTIONS).toContain('local-facts');
    expect(REVIEW_BLOCKING_COLLECTIONS).toContain('local-facts');
    expect(isVenueRecordCollection('local-facts')).toBe(true);
    expect(cmsPathFor('local-facts', 4)).toBe('/locations/facts');
    expect(noticeTitle('local-facts', { locationSlug: 'west-nyack' })).toBe('West Nyack local facts');
    expect(docTitle('local-facts', { locationSlug: 'manassas' })).toBe('Manassas local facts');
    const changes = diffDocs(
      'local-facts',
      { locationSlug: 'manassas', parking: { text: 'Free parking.' } },
      { locationSlug: 'manassas', parking: { text: 'Free parking.', es: 'Estacionamiento gratis.' }, nearbyTowns: [{ name: 'Bristow' }] },
    );
    expect(changes).toEqual([
      { after: 'Estacionamiento gratis.', before: '', label: 'Parking (Spanish)' },
      { after: 'Bristow', before: '', label: 'Nearby towns and areas' },
    ]);
  });
});

describe('local facts form', () => {
  it('reads English, the venue’s languages and towns, and leaves Approved to reviewers', () => {
    const id = '5';
    const data = form({
      [factKey(id, 'landmark')]: '  Manassas Mall ',
      [factKey(id, 'landmarkIsInside')]: 'on',
      [factKey(id, 'parking.text')]: 'Parking is free.',
      [factKey(id, 'parking.es')]: 'El estacionamiento es gratuito.',
      [factKey(id, 'parking.nl')]: 'Ignored: Manassas is on the US site.',
      [factKey(id, 'nearbyTowns')]: 'Bristow\nGainesville, bristow\n',
      [factKey(id, 'published')]: 'on',
    });
    const manager = factsDataFromForm(data, id, 'manassas', { canApprove: false });
    expect(manager.ok).toBe(true);
    if (!manager.ok) return;
    expect(manager.data.landmark).toBe('Manassas Mall');
    expect(manager.data.landmarkIsInside).toBe(true);
    expect(manager.data.parking).toEqual({ es: 'El estacionamiento es gratuito.', text: 'Parking is free.' });
    expect(manager.data.nearbyTowns).toEqual([{ name: 'Bristow' }, { name: 'Gainesville' }]);
    expect(manager.data).not.toHaveProperty('published');
    const staff = factsDataFromForm(data, id, 'manassas', { canApprove: true });
    expect(staff.ok && staff.data.published).toBe(true);
  });

  it('refuses markup, overlong text and a translation without English, naming the field', () => {
    expect(factsDataFromForm(form({ [factKey('1', 'where.text')]: 'Inside <b>the mall</b>' }), '1', 'manassas', { canApprove: true })).toMatchObject({
      field: 'where.text',
      ok: false,
    });
    expect(factsDataFromForm(form({ [factKey('1', 'transit.text')]: 'x'.repeat(201) }), '1', 'manassas', { canApprove: true })).toMatchObject({
      field: 'transit.text',
      ok: false,
    });
    expect(factsDataFromForm(form({ [factKey('1', 'goodFor.nl')]: 'Gezinnen' }), '1', 'antwerp', { canApprove: true })).toMatchObject({
      field: 'goodFor.text',
      ok: false,
    });
  });

  it('gives each fact its own limit, with more room for translations', () => {
    for (const fact of TEXT_FACTS) {
      expect(fact.maxLength, fact.name).toBeGreaterThanOrEqual(140);
      expect(fact.maxLength, fact.name).toBeLessThanOrEqual(200);
    }
    expect(factMaxLength('parking')).toBe(160);
    expect(factMaxLength('parking', 'es')).toBe(230);
    const check = (field: string, text: string) =>
      factsDataFromForm(form({ [factKey('1', 'parking.text')]: 'Parking is free.', [factKey('1', field)]: text }), '1', 'manassas', {
        canApprove: true,
      });
    expect(check('parking.text', 'x'.repeat(160)).ok).toBe(true);
    expect(check('parking.text', 'x'.repeat(161))).toMatchObject({
      field: 'parking.text',
      message: 'Parking: Keep it to 160 characters (it has 161).',
      ok: false,
    });
    expect(check('parking.es', 'x'.repeat(230)).ok).toBe(true);
    expect(check('parking.es', 'x'.repeat(231))).toMatchObject({ field: 'parking.es', ok: false });
  });

  it('applies the same limits when a record is saved through the CMS API', () => {
    const parking = LocalFacts.fields.find((field: { name?: string }) => field.name === 'parking') as {
      fields: { name: string; maxLength: number; validate: (value: unknown) => true | string }[];
    };
    const english = parking.fields.find((field) => field.name === 'text')!;
    const spanish = parking.fields.find((field) => field.name === 'es')!;
    expect(english.maxLength).toBe(160);
    expect(english.validate('x'.repeat(161))).toBe('Keep it to 160 characters (it has 161).');
    expect(spanish.validate('x'.repeat(230))).toBe(true);
  });

  it('keeps every fact already in the CMS within its new limit', () => {
    for (const venue of LOCAL_FACTS_SNAPSHOT) {
      for (const [name, text] of Object.entries(venue.facts)) {
        expect(text.length, `${venue.locationSlug} ${name}`).toBeLessThanOrEqual(factMaxLength(name));
      }
      for (const [code, facts] of Object.entries(venue.translations)) {
        for (const [name, text] of Object.entries(facts as Record<string, string>)) {
          expect(text.length, `${venue.locationSlug} ${name} ${code}`).toBeLessThanOrEqual(factMaxLength(name, code));
        }
      }
    }
  });

  it('only saves venues whose facts changed', () => {
    const stored = { landmark: 'Center City', landmarkIsInside: false, nearbyTowns: [], parking: { text: 'Street parking.' } };
    expect(factsChanged(stored, { landmark: 'Center City', landmarkIsInside: false, nearbyTowns: [], parking: { text: 'Street parking.', es: '' } })).toBe(false);
    expect(factsChanged(stored, { landmark: 'Center City', landmarkIsInside: false, nearbyTowns: [{ name: 'Fishtown' }] })).toBe(true);
    expect(parseTowns('A, B\nA\n')).toEqual(['A', 'B']);
  });

  it('shows translation boxes only for the languages the venue’s site publishes', () => {
    expect(factLanguagesFor('manassas')).toEqual(['es']);
    expect(factLanguagesFor('eindhoven')).toEqual(['nl', 'fr', 'es']);
    expect(missingFactTranslations({ locationSlug: 'antwerp', parking: { text: 'Free', nl: 'Gratis' } })).toEqual([
      'Parking (French)',
      'Parking (Spanish)',
    ]);
  });
});

describe('local facts seed', () => {
  it('starts the CMS with exactly the facts and translations the site already had', () => {
    const byLocale = esByLocale();
    expect(LOCAL_FACTS_SNAPSHOT).toHaveLength(15);
    for (const seeded of LOCAL_FACTS_SNAPSHOT) {
      const location = repoLocations.find((entry: { slug: string }) => entry.slug === seeded.locationSlug);
      const expected = repoLocalFacts(location, byLocale);
      expect({ ...seeded }, seeded.locationSlug).toEqual({
        facts: expected.facts,
        landmark: expected.landmark,
        landmarkIsInside: expected.landmarkIsInside,
        locationSlug: expected.slug,
        nearbyTowns: expected.nearbyTowns,
        translations: expected.translations,
      });
    }
  });

  it('maps Manassas’s facts without inventing any', () => {
    const manassas = LOCAL_FACTS_SNAPSHOT.find((entry) => entry.locationSlug === 'manassas')!;
    expect(manassas.landmark).toBe('Manassas Mall');
    expect(manassas.landmarkIsInside).toBe(true);
    expect(Object.keys(manassas.facts).sort()).toEqual(['goodFor', 'parking', 'transit', 'where']);
    expect(manassas.facts.parking).toBe(
      'Parking is free in the Manassas Mall lots. The mall has bus parking and easy drop-off for school and tour buses.',
    );
    expect((manassas.translations as Record<string, Record<string, string>>).es.where).toMatch(/^Dentro de Manassas Mall/);
    const philadelphia = LOCAL_FACTS_SNAPSHOT.find((entry) => entry.locationSlug === 'philadelphia')!;
    expect(philadelphia).toMatchObject({ facts: {}, landmark: 'Center City', landmarkIsInside: false });
  });
});

describe('site build merge', () => {
  const manassas = repoLocations.find((entry: { slug: string }) => entry.slug === 'manassas');
  const philadelphia = repoLocations.find((entry: { slug: string }) => entry.slug === 'philadelphia');

  it('uses the CMS record as the source and falls back to the repo facts without one', () => {
    const cms = normalizeLocalFacts({
      landmark: 'Center City',
      landmarkIsInside: false,
      locationSlug: 'philadelphia',
      nearbyTowns: [{ name: 'Fishtown' }],
      parking: { es: 'Estacionamiento en la calle.', text: 'Street parking nearby.' },
    });
    const [phl, mns] = applyLocalFacts([philadelphia, manassas], [cms], esByLocale());
    expect(phl.venueFacts).toEqual({
      facts: { parking: 'Street parking nearby.' },
      translations: { es: { parking: 'Estacionamiento en la calle.' } },
    });
    expect(phl.areaServed).toEqual(['Fishtown']);
    expect(phl.containedIn).toBeUndefined();
    expect(phl.landmark).toBe('Center City');
    // No CMS record for Manassas: its repo facts still render.
    expect(mns.venueFacts.facts.where).toMatch(/^Inside Manassas Mall/);
    expect(mns.containedIn).toBe('Manassas Mall');
    expect(mns.localFacts.areaServed).toContain('Prince William County');
  });

  it('lets the CMS clear a fact, the landmark or the towns', () => {
    const cleared = normalizeLocalFacts({ locationSlug: 'manassas' });
    const [mns] = applyLocalFacts([manassas], [cleared]);
    expect(mns.venueFacts).toBeUndefined();
    expect(mns.containedIn).toBeUndefined();
    expect(mns.localFacts.containedIn).toBeUndefined();
    expect(mns.localFacts.areaServed).toBeUndefined();
    expect(mns.areaServed).toBeUndefined();
  });

  it('feeds schema.org areaServed and containedInPlace from the merged facts', () => {
    const cms = normalizeLocalFacts({
      landmark: 'Palisades Center',
      landmarkIsInside: true,
      locationSlug: 'west-nyack',
      nearbyTowns: [{ name: 'Nyack' }, { name: 'Rockland County' }],
    });
    const westNyack = repoLocations.find((entry: { slug: string }) => entry.slug === 'west-nyack');
    const [merged] = applyLocalFacts([westNyack], [cms]);
    const node = localBusinessNode(merged as LocationRecord, '/west-nyack');
    expect(node?.areaServed).toEqual(['Nyack', 'Rockland County']);
    expect(node?.containedInPlace).toEqual({ '@type': 'Place', name: 'Palisades Center' });
  });
});

describe('venue page facts', () => {
  const location = {
    ...repoLocations.find((entry: { slug: string }) => entry.slug === 'manassas'),
    venueFacts: {
      facts: { parking: 'Parking is free.', transit: 'Bus 12 stops outside.', where: 'Inside Manassas Mall.' },
      translations: { es: { parking: 'El estacionamiento es gratuito.' } },
    },
  } as LocationRecord;

  it('renders a Visiting section with marked labels and facts, and nothing without facts', () => {
    const html = venueFactsSectionHtml(location);
    expect(html).toContain('<h2 class="local-venue-title"');
    expect(html).toContain('data-i18n-fact>Visiting Time Mission Manassas</h2>');
    expect(html).toContain('<dt data-i18n-fact>Parking</dt>');
    expect(html).toContain('<dd data-i18n-fact>Bus 12 stops outside.</dd>');
    expect(html.indexOf('Where')).toBeLessThan(html.indexOf('Parking'));
    expect(venueFactsSectionHtml({ ...location, venueFacts: undefined } as LocationRecord)).toBe('');
  });

  it('places the section before the FAQ', () => {
    const page = '<section class="hero"></section>\n    <section class="mini-faq" id="faq"></section>';
    const html = withVenueFactsSection(page, location);
    expect(html.indexOf('id="visiting"')).toBeGreaterThan(html.indexOf('hero'));
    expect(html.indexOf('id="visiting"')).toBeLessThan(html.indexOf('mini-faq'));
  });

  it('adds parking and getting-here questions answered from the facts', () => {
    expect(venueFactFaqItems(location)).toEqual([
      { a: 'Parking is free.', fact: true, q: 'Is there parking at Time Mission Manassas?' },
      { a: 'Bus 12 stops outside.', fact: true, q: 'How do I get to Time Mission Manassas?' },
    ]);
    const items = locationPageFaqItems(location);
    expect(items.map((item) => item.q)).toContain('Is there parking at Time Mission Manassas?');
    expect(locationFaqItemsHtml(items.filter((item) => item.fact))).toContain(
      '<span data-i18n-fact>Is there parking at Time Mission Manassas?</span>',
    );
  });

  it('translates facts and labels on localized pages, keeping and reporting untranslated facts', () => {
    const { map, missing } = factTranslations([location], 'es');
    const html = localizeFactCopy(venueFactsSectionHtml(location), map, new Set());
    expect(html).toContain('Cómo visitar Time Mission Manassas');
    expect(html).toContain('<dt data-i18n-fact>Estacionamiento</dt>');
    expect(html).toContain('El estacionamiento es gratuito.');
    const untranslated = new Set<string>();
    localizeFactCopy(venueFactsSectionHtml(location), map, untranslated);
    expect([...untranslated]).toEqual(['Inside Manassas Mall.', 'Bus 12 stops outside.']);
    expect(missing.sort()).toEqual(['manassas transit', 'manassas where']);
    expect(map.get('Is there parking at Time Mission Manassas?')).toBe('¿Hay estacionamiento en Time Mission Manassas?');
  });
});

describe('reading local facts at build time', () => {
  it('falls back to the repo facts when the CMS has no local facts yet, even in strict builds', async () => {
    const { vi } = await import('vitest');
    const os = await import('node:os');
    const { generatePublicLocations } = await import('../scripts/generate-public-locations.mjs');
    const outputPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-lf-')), 'locations.json');
    const previous = { ...process.env };
    process.env.PAYLOAD_CMS_BUILD_STRICT = 'true';
    process.env.PAYLOAD_CMS_ALLOWED_HOSTS = 'cms.example.com';
    process.env.TM_SITE_PROFILE = 'us';
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      String(url).includes('/api/globals/site-settings')
        ? Response.json({ showLocalFacts: true })
        : String(url).includes('/api/local-facts')
          ? new Response('Not found', { status: 404 })
          : Response.json({ docs: [] }),
    ));
    try {
      await generatePublicLocations({ origin: 'https://cms.example.com', outputPath });
      const written = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
      const manassas = written.locations.find((entry: { slug: string }) => entry.slug === 'manassas');
      expect(manassas.venueFacts.facts.parking).toMatch(/^Parking is free/);
      expect(manassas.containedIn).toBe('Manassas Mall');
    } finally {
      vi.unstubAllGlobals();
      process.env = previous;
    }
  });

  // With the switch off (or a CMS that predates it), the location records stay exactly
  // as data/locations.json had them before local facts existed.
  it.each([
    ['off', () => Response.json({ showLocalFacts: false })],
    ['missing (404)', () => new Response('Not found', { status: 404 })],
  ])('leaves the location records untouched when the switch is %s', async (_label, settings) => {
    const { vi } = await import('vitest');
    const os = await import('node:os');
    const { generatePublicLocations } = await import('../scripts/generate-public-locations.mjs');
    const outputPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-lf-')), 'locations.json');
    const previous = { ...process.env };
    process.env.PAYLOAD_CMS_BUILD_STRICT = 'true';
    process.env.PAYLOAD_CMS_ALLOWED_HOSTS = 'cms.example.com';
    process.env.TM_SITE_PROFILE = 'us';
    const factDoc = { locationSlug: 'manassas', landmark: 'CMS Landmark', landmarkIsInside: true, parking: { text: 'CMS parking.' }, published: true };
    const fetchMock = vi.fn(async (url: string) =>
      String(url).includes('/api/globals/site-settings')
        ? settings()
        : String(url).includes('/api/local-facts')
          ? Response.json({ docs: [factDoc] })
          : Response.json({ docs: [] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    try {
      await generatePublicLocations({ origin: 'https://cms.example.com', outputPath });
      const written = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
      const repo = JSON.parse(fs.readFileSync(path.join(root, 'data/locations.json'), 'utf8'));
      const manassas = written.locations.find((entry: { slug: string }) => entry.slug === 'manassas');
      const repoManassas = repo.locations.find((entry: { slug: string }) => entry.slug === 'manassas');
      expect(manassas.venueFacts).toBeUndefined();
      expect(manassas.areaServed).toBeUndefined();
      expect(manassas.landmark).toBe(repoManassas.landmark);
      expect(manassas.containedIn).toBe(repoManassas.containedIn);
      expect(manassas.localFacts).toEqual(repoManassas.localFacts);
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/local-facts'))).toBe(false);
    } finally {
      vi.unstubAllGlobals();
      process.env = previous;
    }
  });
});
