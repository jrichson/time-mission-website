import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { LocalGroupPages } from '../cms/collections/LocalGroupPages.js';
import { REVIEW_BLOCKING_COLLECTIONS } from '../cms/lib/cms-deploy-gate.js';
import { cmsPathFor, noticeTitle } from '../cms/lib/cms-notify.js';
import {
  ANSWER_MAX_LENGTH,
  INTRO_MAX_LENGTH,
  QUESTION_MAX_LENGTH,
  groupPageGaps,
  groupPagePath,
  missingGroupPageTranslations,
  normalizeLocalGroupPage,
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
import { MANASSAS_GROUP_PAGES_SEED } from '../cms/migration-data/20261208_manassas_group_pages_seed';
import { withGroupPageHeads } from '../scripts/generate-group-page-i18n.mjs';
import { unreviewedVenues } from '../scripts/lib/release-guard.mjs';
import {
  groupPageCopy,
  groupPageTranslations,
  placeName,
  readyGroupPages,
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
    intro: { text: 'Teams compete across 25+ mission rooms inside Manassas Mall.', es: 'Los equipos compiten en Manassas Mall.' },
    points: [{ point: { text: 'Free parking.' } }, { point: { text: '' } }],
    questions: [
      { question: { text: 'Is parking free?' }, answer: { text: 'Yes, in the mall lots.' } },
      { question: { text: 'How do we book?' }, answer: { text: 'Online or by inquiry.' } },
    ],
    maxGroupSize: 120,
    ...overrides,
  };
}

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

  it('keeps only filled boxes and translations of filled English', () => {
    const entry = normalizeLocalGroupPage(readyDoc({ intro: { text: '', es: 'Solo español' } }));
    expect(entry?.intro).toEqual({ en: '', translations: {} });
    expect(entry?.points).toEqual([{ en: 'Free parking.', translations: {} }]);
    expect(entry?.questions).toHaveLength(2);
    expect(entry?.maxGroupSize).toBe(120);
  });

  it('goes local only with an intro and at least two questions', () => {
    expect(groupPageGaps(normalizeLocalGroupPage(readyDoc()))).toEqual([]);
    expect(groupPageGaps(normalizeLocalGroupPage(readyDoc({ intro: { text: '' } })))).toEqual(['Add an intro']);
    expect(groupPageGaps(normalizeLocalGroupPage(readyDoc({ questions: [] })))).toEqual([
      'Add at least 2 questions with answers',
    ]);
    expect(groupPageGaps(null)).toEqual(['Nothing filled in yet']);
  });

  it('refuses markup, web addresses and text over the limit', () => {
    expect(plainTextProblem('<b>hi</b>', 50)).toMatch(/plain text/);
    expect(plainTextProblem('See https://example.com', 50)).toMatch(/web addresses/);
    expect(plainTextProblem('www.example.com', 50)).toMatch(/web addresses/);
    expect(plainTextProblem('x'.repeat(INTRO_MAX_LENGTH + 1), INTRO_MAX_LENGTH)).toMatch(/Keep it under/);
    expect(plainTextProblem('Free parking at the mall.', 50)).toBeNull();
  });

  it('lists the boxes a venue site will show in English', () => {
    expect(missingGroupPageTranslations(readyDoc())).toEqual([
      'Point 1 (Spanish)',
      'Question 1 (Spanish)',
      'Answer 1 (Spanish)',
      'Question 2 (Spanish)',
      'Answer 2 (Spanish)',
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
    const saved = guard({ data: { intro: { text: 'New' } }, operation: 'update', originalDoc: stored, req: { user: manager } });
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
    const changes = diffDocs('local-group-pages', readyDoc(), readyDoc({ intro: { text: 'Changed.' } }));
    expect(changes.map((change) => change.label)).toEqual(['Intro', 'Intro (Spanish)']);
  });
});

describe('the CMS form', () => {
  it('reads the boxes for the venue languages and drops empty rows', () => {
    const result = groupPageDataFromForm(
      form({
        'intro.text': 'Teams compete.',
        'intro.es': 'Los equipos compiten.',
        'intro.nl': 'Ignored for a US venue',
        'points.0.text': '',
        'points.1.text': 'Free parking.',
        'questions.0.question.text': 'Is parking free?',
        'questions.0.answer.text': 'Yes.',
        maxGroupSize: '80',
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
        intro: { text: 'Teams compete.', es: 'Los equipos compiten.' },
        maxGroupSize: 80,
        points: [{ point: { text: 'Free parking.', es: '' } }],
        published: true,
        questions: [{ question: { text: 'Is parking free?', es: '' }, answer: { text: 'Yes.', es: '' } }],
      },
    });
  });

  it('never sets Approved for a venue manager', () => {
    const result = groupPageDataFromForm(form({ 'intro.text': 'Hi.', published: 'on' }), '5', 'manassas', { canApprove: false });
    expect(result.ok && 'published' in result.data).toBe(false);
  });

  it('needs both halves of a question, English with a translation, and a sensible size', () => {
    expect(groupPageDataFromForm(form({ 'questions.1.question.text': 'Q?' }), '5', 'manassas', { canApprove: true })).toMatchObject({
      ok: false,
      field: 'questions.1.answer.text',
    });
    expect(groupPageDataFromForm(form({ 'questions.0.answer.text': 'A.' }), '5', 'manassas', { canApprove: true })).toMatchObject({
      ok: false,
      field: 'questions.0.question.text',
    });
    expect(groupPageDataFromForm(form({ 'intro.es': 'Hola' }), '5', 'manassas', { canApprove: true })).toMatchObject({
      ok: false,
      field: 'intro.text',
    });
    expect(groupPageDataFromForm(form({ maxGroupSize: '2.5' }), '5', 'manassas', { canApprove: true })).toMatchObject({
      ok: false,
      field: 'maxGroupSize',
    });
    expect(
      groupPageDataFromForm(form({ 'questions.0.question.text': 'x'.repeat(QUESTION_MAX_LENGTH + 1) }), '5', 'manassas', {
        canApprove: true,
      }),
    ).toMatchObject({ ok: false, field: 'questions.0.question.text' });
  });

  it('notices changes and leaves untouched pages alone', () => {
    const stored = readyDoc();
    const same = {
      intro: stored.intro,
      maxGroupSize: 120,
      points: [{ point: { text: 'Free parking.', es: '' } }],
      published: true,
      questions: stored.questions,
    };
    expect(groupPageChanged(stored, same, 'manassas')).toBe(false);
    expect(groupPageChanged(stored, { ...same, maxGroupSize: 90 }, 'manassas')).toBe(true);
    expect(groupPageChanged(stored, { ...same, published: false }, 'manassas')).toBe(true);
    expect(groupPageHasContent({ intro: { text: '' }, points: [], questions: [], maxGroupSize: null })).toBe(false);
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

describe('the Manassas seed', () => {
  it('starts every Manassas page as a ready draft within the limits', () => {
    expect(MANASSAS_GROUP_PAGES_SEED.map((entry) => entry.page).sort()).toEqual(
      ['bachelor-ette', 'birthdays', 'corporate', 'field-trips', 'holidays', 'hub', 'private-events'].sort(),
    );
    for (const entry of MANASSAS_GROUP_PAGES_SEED) {
      expect(entry.intro.text.length).toBeLessThanOrEqual(INTRO_MAX_LENGTH);
      expect(entry.intro.text).not.toMatch(/[{}<>]/);
      for (const row of entry.questions) {
        expect(row.question.text.length).toBeLessThanOrEqual(QUESTION_MAX_LENGTH);
        expect(row.answer.text.length).toBeLessThanOrEqual(ANSWER_MAX_LENGTH);
        expect(`${row.question.text}${row.answer.text}`).not.toMatch(/[{}<>]/);
      }
      const normalized = normalizeLocalGroupPage({ ...entry, locationSlug: 'manassas', published: false });
      expect(groupPageGaps(normalized)).toEqual([]);
    }
  });
});

describe('building local group pages', () => {
  it('uses only approved, ready pages', () => {
    const pages = readyGroupPages([
      readyDoc(),
      readyDoc({ page: 'birthdays', published: false }),
      readyDoc({ page: 'holidays', questions: [] }),
    ]);
    expect(pages.map((entry) => entry?.path)).toEqual(['/manassas/groups/corporate']);
  });

  it('names places in each language', () => {
    expect(placeName(manassas)).toBe('Manassas, VA');
    expect(placeName(antwerp, 'fr')).toBe('Anvers');
    expect(groupPageCopy('metaTitle', { location: manassas, page: 'bachelor-ette' })).toBe(
      'Bachelor & Bachelorette Parties in Manassas, VA | Time Mission',
    );
  });

  it('translates the labels and the CMS text that has a translation', () => {
    const entries = readyGroupPages([readyDoc()]);
    const { map, missing } = groupPageTranslations(entries, repoLocations, 'es');
    expect(map.get('Corporate events in Manassas, VA')).toBe('Eventos corporativos en Manassas, VA');
    expect(map.get('Groups of up to 120 guests')).toBe('Grupos de hasta 120 personas');
    expect(map.get('Teams compete across 25+ mission rooms inside Manassas Mall.')).toBe('Los equipos compiten en Manassas Mall.');
    expect(missing.map((row: { english: string }) => row.english)).toContain('Free parking.');
    const html = localizeFactCopy('<h2 data-i18n-fact>Why groups pick Time Mission Manassas</h2>', map);
    expect(html).toBe('<h2 data-i18n-fact>Por qué los grupos eligen Time Mission Manassas</h2>');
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
