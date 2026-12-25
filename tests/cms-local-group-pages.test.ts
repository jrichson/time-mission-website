import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { LocalGroupPages } from '../cms/collections/LocalGroupPages.js';
import { REVIEW_BLOCKING_COLLECTIONS } from '../cms/lib/cms-deploy-gate.js';
import { cmsPathFor, noticeTitle } from '../cms/lib/cms-notify.js';
import {
  NOTE_MAX_LENGTH,
  GROUP_PAGE_VALUES,
  answeringFacts,
  groupPageIndexGaps,
  groupPageIndexable,
  groupPagePath,
  missingGroupPageTranslations,
  normalizeLocalGroupPage,
  pageLanguagesFor,
  noteRepeats,
  noteSimilarity,
  plainTextProblem,
} from '../cms/lib/local-group-pages.js';
import {
  groupKey,
  groupPageChanged,
  groupPageDataFromForm,
  groupPageHasContent,
} from '../cms/lib/local-group-pages-form';
import { REVIEW_COLLECTIONS, diffDocs, docTitle, isVenueRecordCollection } from '../cms/lib/review-diff';
import { venueManagerCan } from '../cms/lib/venue-scope.js';
import { GROUP_PAGE_PHOTOS, groupPagePhoto } from '../cms/lib/group-page-photos.js';
import { withGroupPageHeads } from '../scripts/generate-group-page-i18n.mjs';
import { unreviewedVenues } from '../scripts/lib/release-guard.mjs';
import {
  groupPageCopy,
  groupPagesForBuild,
  groupPageTranslations,
  landmarkLine,
  placeName,
  pricesLine,
} from '../scripts/lib/local-group-pages.mjs';
import { localizeFactCopy } from '../scripts/lib/local-facts.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoLocations = JSON.parse(fs.readFileSync(path.join(root, 'data/locations.json'), 'utf8')).locations;
const pageI18n = JSON.parse(fs.readFileSync(path.join(root, 'src/data/site/page-i18n.json'), 'utf8'));
const manassas = repoLocations.find((location: { slug: string }) => location.slug === 'manassas');
const antwerp = repoLocations.find((location: { slug: string }) => location.slug === 'antwerp');

const admin = { collection: 'users', id: 1, role: 'admin' };
const manager = { collection: 'users', id: 7, role: 'venue_manager', venues: ['manassas'], canEditGroupPages: true };
const managerOff = { ...manager, canEditGroupPages: false };

function readyDoc(overrides: Record<string, unknown> = {}) {
  return {
    locationSlug: 'manassas',
    page: 'corporate',
    published: true,
    note: { text: 'Weekday mornings are set aside for company teams.', es: 'Las mañanas entre semana son para equipos de empresa.' },
    ...overrides,
  };
}

const facts = {
  where: 'Inside Manassas Mall.',
  largestGroup: 'Groups of up to 60 play at once.',
  foodAndCake: 'Pizza and drinks can be added. Bring your own cake.',
};

function form(entries: Record<string, string>, id = '5') {
  const data = new FormData();
  for (const [field, value] of Object.entries(entries)) data.set(groupKey(id, field), value);
  return data;
}

describe('local group page rules', () => {
  it('builds the page path for the groups page and each type', () => {
    expect(groupPagePath('manassas', 'hub')).toBe('/manassas/groups');
    expect(groupPagePath('manassas', 'field-trips')).toBe('/manassas/groups/field-trips');
    expect(groupPagePath('manassas', 'nope')).toBe('');
  });

  it('keeps the note and only translations of a filled English note', () => {
    expect(normalizeLocalGroupPage(readyDoc())?.note).toEqual({
      en: 'Weekday mornings are set aside for company teams.',
      translations: { es: 'Las mañanas entre semana son para equipos de empresa.' },
    });
    expect(normalizeLocalGroupPage(readyDoc({ note: { text: '', es: 'Solo español' } }))?.note).toEqual({ en: '', translations: {} });
  });

  it('makes a group type page its own Google page only with a note and a fact it answers', () => {
    expect(answeringFacts('corporate', facts)).toEqual(['largestGroup', 'foodAndCake']);
    expect(answeringFacts('bachelor-ette', { largestGroup: 'x' })).toEqual([]);
    expect(groupPageIndexable({ page: 'corporate', note: 'A note.', facts })).toBe(true);
    expect(groupPageIndexable({ page: 'corporate', note: '', facts })).toBe(false);
    expect(groupPageIndexable({ page: 'bus-tours', note: 'A note.', facts })).toBe(true);
    expect(groupPageIndexable({ page: 'bus-tours', note: 'A note.', facts: { parking: 'x' } })).toBe(false);
    expect(groupPageIndexable({ page: 'bachelor-ette', note: 'A note.', facts: { largestGroup: 'x' } })).toBe(false);
    expect(groupPageIndexGaps({ page: 'corporate', note: '', facts: { where: 'x' } })).toEqual([
      'Add a note and approve it',
      'Fill in one of the local facts this page answers',
    ]);
  });

  it('makes the groups page its own Google page once the venue has facts', () => {
    expect(groupPageIndexable({ page: 'hub', note: '', facts: { where: 'Inside the mall.' } })).toBe(true);
    expect(groupPageIndexable({ page: 'hub', note: 'A note.', facts: {} })).toBe(false);
    expect(groupPageIndexGaps({ page: 'hub', note: '', facts: {} })).toEqual(["Fill in the venue's local facts"]);
  });

  it('warns when a note repeats what the page already shows', () => {
    expect(noteRepeats('Free parking at 8300 Sudley Rd for teams of 2 to 5 across 25+ rooms.', { landmark: 'Manassas Mall' })).toEqual([
      'the address',
      'parking',
      'team size',
      'the number of rooms',
    ]);
    expect(noteRepeats('Right by the Manassas Mall food court.', { landmark: 'Manassas Mall' })).toEqual(['"Manassas Mall"']);
    expect(noteRepeats('Weekday mornings are quiet for younger kids.', { landmark: 'Manassas Mall' })).toEqual([]);
  });

  it('measures how alike two notes are', () => {
    expect(noteSimilarity('Weekday mornings are quiet.', 'Weekday mornings are quiet.')).toBe(1);
    expect(noteSimilarity('Weekday mornings are quiet.', 'Buses unload at the north door.')).toBeLessThan(0.2);
    expect(noteSimilarity('', 'Anything')).toBe(0);
  });

  it('refuses markup, web addresses and text over the limit', () => {
    expect(plainTextProblem('<b>hi</b>', 50)).toMatch(/plain text/);
    expect(plainTextProblem('See https://example.com', 50)).toMatch(/web addresses/);
    expect(plainTextProblem('www.example.com', 50)).toMatch(/web addresses/);
    expect(plainTextProblem('x'.repeat(NOTE_MAX_LENGTH + 1), NOTE_MAX_LENGTH)).toMatch(/Keep it to 200 characters/);
    expect(plainTextProblem('Free parking at the mall.', 50)).toBeNull();
  });

  it('lists a note the venue site will show in English', () => {
    expect(missingGroupPageTranslations(readyDoc())).toEqual([]);
    expect(missingGroupPageTranslations(readyDoc({ note: { text: 'Hi.' } }))).toEqual(['Note (Spanish)']);
    expect(missingGroupPageTranslations(readyDoc({ locationSlug: 'antwerp', note: { text: 'Hi.' } }))).toEqual([
      'Note (Dutch)',
      'Note (French)',
      'Note (Spanish)',
    ]);
  });
});

describe('the CMS collection', () => {
  const access = LocalGroupPages.access;

  it('lets venue managers in only with the Group pages switch', () => {
    expect(venueManagerCan(manager, 'groupPages')).toBe(true);
    expect(venueManagerCan(managerOff, 'groupPages')).toBe(false);
    expect(access.admin({ req: { user: managerOff } })).toBe(false);
    expect(access.update({ req: { user: manager } })).toEqual({ locationSlug: { in: ['manassas'] } });
    expect(access.update({ req: { user: managerOff } })).toBe(false);
    expect(access.delete({ req: { user: manager } })).toBe(false);
    expect(access.delete({ req: { user: admin } })).toBe(true);
  });

  it('shows the public only approved pages', () => {
    expect(access.read({ req: { user: null } })).toEqual({ published: { equals: true } });
  });

  it('sends manager saves to review and keeps them on their venues', () => {
    const guard = LocalGroupPages.hooks.beforeChange.at(-1)! as (args: Record<string, unknown>) => Record<string, unknown>;
    const stored = { locationSlug: 'manassas', page: 'corporate', published: true };
    const saved = guard({ data: { note: { text: 'New' } }, operation: 'update', originalDoc: stored, req: { user: manager } });
    expect(saved).toMatchObject({ key: 'manassas/corporate', needsReview: true });
    expect(saved).not.toHaveProperty('published');
    const created = guard({ data: { locationSlug: 'manassas', page: 'hub' }, operation: 'create', req: { user: manager } });
    expect(created).toMatchObject({ key: 'manassas/hub', needsReview: true, published: false });
    expect(() =>
      guard({ data: { locationSlug: 'dallas', page: 'hub' }, operation: 'create', req: { user: manager } }),
    ).toThrow(/venues assigned to you/);
    expect(guard({ data: { locationSlug: 'dallas', page: 'hub' }, operation: 'create', req: { user: admin } })).toEqual({
      key: 'dallas/hub',
      locationSlug: 'dallas',
      page: 'hub',
    });
  });

  it('is reviewed, blocks deploys while waiting, and links to its CMS page', () => {
    expect(REVIEW_COLLECTIONS).toContain('local-group-pages');
    expect(REVIEW_BLOCKING_COLLECTIONS).toContain('local-group-pages');
    expect(isVenueRecordCollection('local-group-pages')).toBe(false);
    expect(cmsPathFor('local-group-pages', 4)).toBe('/locations/groups');
    expect(noticeTitle('local-group-pages', { locationSlug: 'manassas', page: 'corporate' })).toBe(
      'Manassas corporate events page',
    );
    expect(docTitle('local-group-pages', { locationSlug: 'manassas', page: 'hub' })).toBe('Manassas all groups page');
    const changes = diffDocs('local-group-pages', readyDoc(), readyDoc({ note: { text: 'Changed.' } }));
    expect(changes.map((change) => change.label)).toEqual(['Note', 'Note (Spanish)']);
  });
});

describe('the CMS form', () => {
  it('reads the note in the venue languages', () => {
    const result = groupPageDataFromForm(
      form({
        'note.text': 'Weekday mornings are quiet.',
        'note.es': 'Las mañanas son tranquilas.',
        'note.nl': 'Ignored for a US venue',
        published: 'on',
      }),
      '5',
      'manassas',
      { canApprove: true },
    );
    expect(result).toEqual({
      ok: true,
      data: {
        heroPhoto: null,
        note: { text: 'Weekday mornings are quiet.', es: 'Las mañanas son tranquilas.' },
        published: true,
      },
    });
  });

  it('never sets Approved for a venue manager', () => {
    const result = groupPageDataFromForm(form({ 'note.text': 'Hi.', published: 'on' }), '5', 'manassas', { canApprove: false });
    expect(result.ok && 'published' in result.data).toBe(false);
  });

  it('needs English with a translation and a note within the limit', () => {
    expect(groupPageDataFromForm(form({ 'note.es': 'Hola' }), '5', 'manassas', { canApprove: true })).toMatchObject({
      ok: false,
      field: 'note.text',
    });
    expect(
      groupPageDataFromForm(form({ 'note.text': 'x'.repeat(NOTE_MAX_LENGTH + 1) }), '5', 'manassas', { canApprove: true }),
    ).toMatchObject({ ok: false, field: 'note.text' });
  });

  it('notices changes and leaves untouched pages alone', () => {
    const stored = readyDoc();
    const same = { heroPhoto: null, note: stored.note, published: true };
    expect(groupPageChanged(stored, same, 'manassas')).toBe(false);
    expect(groupPageChanged(stored, { ...same, note: { text: 'Other.' } }, 'manassas')).toBe(true);
    expect(groupPageChanged(stored, { ...same, published: false }, 'manassas')).toBe(true);
    expect(groupPageHasContent({ note: { text: '' }, heroPhoto: null })).toBe(false);
    expect(groupPageHasContent({ note: { text: 'Hi.' }, heroPhoto: null })).toBe(true);
  });
});

describe('hero photos', () => {
  it('only offers photos whose files exist in every size the page uses', () => {
    expect(GROUP_PAGE_PHOTOS.length).toBeGreaterThanOrEqual(10);
    for (const photo of GROUP_PAGE_PHOTOS) {
      for (const suffix of ['-480.webp', '-800.webp', '-1200.webp', '.jpg']) {
        expect(fs.existsSync(path.join(root, `${photo.base}${suffix}`)), `${photo.base}${suffix}`).toBe(true);
      }
      if (photo.large) expect(fs.existsSync(path.join(root, photo.large.split(' ')[0]))).toBe(true);
      expect(photo.width).toBeGreaterThan(photo.height);
      expect(photo.alt).toMatch(/Time Mission/);
    }
  });

  it('keeps a chosen photo for group types and ignores it on the groups page', () => {
    expect(normalizeLocalGroupPage(readyDoc({ heroPhoto: 'corporate-team-big-bang' }))?.heroPhoto).toBe('corporate-team-big-bang');
    expect(normalizeLocalGroupPage(readyDoc({ page: 'hub', heroPhoto: 'corporate-team-big-bang' }))?.heroPhoto).toBeNull();
    expect(normalizeLocalGroupPage(readyDoc({ heroPhoto: 'not-a-photo' }))?.heroPhoto).toBeNull();
    expect(groupPagePhoto('corporate-team-big-bang')?.label).toBe('Coworkers in Big Bang');
  });

  it('refuses a photo outside the approved set, in the form and the collection', () => {
    expect(groupPageDataFromForm(form({ heroPhoto: 'uploaded.jpg' }), '5', 'manassas', { canApprove: true })).toMatchObject({
      ok: false,
      field: 'heroPhoto',
    });
    const field = LocalGroupPages.fields.find((entry) => 'name' in entry && entry.name === 'heroPhoto') as {
      validate: (value: unknown) => true | string;
    };
    expect(field.validate('uploaded.jpg')).toMatch(/approved photos/);
    expect(field.validate('holiday-parties')).toBe(true);
    expect(field.validate('')).toBe(true);
    const changes = diffDocs('local-group-pages', readyDoc(), readyDoc({ heroPhoto: 'holiday-parties' }));
    expect(changes).toEqual([{ after: 'Holiday party', before: '', label: 'Hero photo' }]);
  });
});

describe('building local group pages', () => {
  it('builds every page for each open venue with shown facts, notes only from approved records', () => {
    const withFacts = { ...manassas, venueFacts: { facts, translations: {} } };
    const pages = groupPagesForBuild(
      [readyDoc(), readyDoc({ page: 'birthdays', published: false }), readyDoc({ page: 'bachelor-ette' })],
      [withFacts, { ...antwerp }, { ...withFacts, slug: 'closed', status: 'coming-soon' }],
    );
    expect(pages).toHaveLength(12);
    const byPage = Object.fromEntries(pages.map((entry: { page: string }) => [entry.page, entry]));
    expect(byPage.hub.indexable).toBe(true);
    expect(byPage.corporate).toMatchObject({ indexable: true, path: '/manassas/groups/corporate' });
    expect(byPage.corporate.note.en).toBe('Weekday mornings are set aside for company teams.');
    // Unapproved note: the page still exists, pointing Google at the national page.
    expect(byPage.birthdays).toMatchObject({ indexable: false, note: { en: '' } });
    // A note and the food fact, which the bachelor page answers.
    expect(byPage['bachelor-ette'].indexable).toBe(true);
    expect(groupPagesForBuild([readyDoc()], [{ ...withFacts, venueFacts: { facts: { where: 'x' }, translations: {} } }])
      .find((entry: { page: string }) => entry.page === 'corporate').indexable).toBe(false);
    expect(groupPagesForBuild([readyDoc()], [manassas])).toEqual([]);
  });

  it('writes the price and landmark lines from the venue data', () => {
    expect(pricesLine(manassas)).toMatch(/^Tickets at Time Mission Manassas start at \$\d+\.\d{2} per guest\./);
    expect(pricesLine({ ...manassas, status: 'coming-soon' })).toBe('');
    expect(landmarkLine({ ...manassas, landmark: 'Manassas Mall', containedIn: 'Manassas Mall' })).toBe('Inside Manassas Mall');
    expect(landmarkLine({ ...manassas, landmark: 'Center City', containedIn: undefined })).toBe('Center City');
    expect(landmarkLine({ ...manassas, landmark: 'Manassas Mall', containedIn: 'Manassas Mall' }, 'es')).toBe('Dentro de Manassas Mall');
  });

  it('names places in each language', () => {
    expect(placeName(manassas)).toBe('Manassas, VA');
    expect(placeName(antwerp, 'fr')).toBe('Anvers');
    expect(groupPageCopy('metaTitle', { location: manassas, page: 'bachelor-ette' })).toBe(
      'Bachelor & Bachelorette Parties in Manassas, VA',
    );
  });

  // Google cuts titles at about 60 characters and descriptions at about 160.
  it('keeps every page title and description short enough to show in full', () => {
    const tooLong = repoLocations.flatMap((location: { slug: string }) => GROUP_PAGE_VALUES.flatMap((page: string) => (
      ['en', ...pageLanguagesFor(location.slug)].flatMap((locale: string) => [
        groupPageCopy('metaTitle', { location, locale, page }),
        groupPageCopy('metaDescription', { location, locale, page }),
      ].filter((text: string, index: number) => text.length > (index === 0 ? 60 : 160)))
    )));
    expect(tooLong).toEqual([]);
  });

  it('translates the labels, lines and approved notes that have a translation', () => {
    const withFacts = { ...manassas, landmark: 'Manassas Mall', containedIn: 'Manassas Mall', venueFacts: { facts, translations: {} } };
    const entries = groupPagesForBuild([readyDoc(), readyDoc({ page: 'holidays', note: { text: 'December evenings book up early.' } })], [withFacts]);
    const { map, missing } = groupPageTranslations(entries, [withFacts], 'es');
    expect(map.get('in Manassas, VA')).toBe('en Manassas, VA');
    expect(map.get('Getting to Time Mission Manassas')).toBe('Cómo llegar a Time Mission Manassas');
    expect(map.get('Inside Manassas Mall')).toBe('Dentro de Manassas Mall');
    expect(map.get(pricesLine(withFacts))).toBe(pricesLine(withFacts, 'es'));
    expect(map.get('Weekday mornings are set aside for company teams.')).toBe('Las mañanas entre semana son para equipos de empresa.');
    expect(missing.map((row: { english: string }) => row.english)).toEqual(['December evenings book up early.']);
    const html = localizeFactCopy('<h2 data-i18n-fact>Getting to Time Mission Manassas</h2>', map);
    expect(html).toBe('<h2 data-i18n-fact>Cómo llegar a Time Mission Manassas</h2>');
  });

  it('keeps page titles translated for every venue (npm run generate:group-page-i18n)', () => {
    expect(withGroupPageHeads(pageI18n, repoLocations)).toEqual(pageI18n);
    expect(pageI18n.routes['/antwerp/groups'].nl['Group Events in Antwerp | Time Mission']).toBe(
      'Groepsuitjes in Antwerpen | Time Mission',
    );
  });
});

describe('the release check', () => {
  it('lists unreviewed group pages by venue and page, and ignores a CMS without them', () => {
    expect(unreviewedVenues({ status: 200, body: { docs: [{ key: 'manassas/corporate', locationSlug: 'manassas' }] } })).toEqual([
      'manassas/corporate',
    ]);
    expect(unreviewedVenues({ status: 404, body: null })).toBeNull();
  });
});
