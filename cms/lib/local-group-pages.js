// Local group pages: short, venue-specific text for a venue's group pages
// (/<venue>/groups and /<venue>/groups/<type>). One record per venue and page.
// Venue managers fill in fixed boxes (an intro, up to three "why here" points
// and up to four questions); the layout, prices, booking buttons and the shared
// group page content stay in code.
//
// A page turns local (its own page, canonical and sitemap entry) only when its
// record is approved and ready: an English intro and at least two questions.
// Until then the venue serves the shared group page, as before.
import { groupPagePhoto } from './group-page-photos.js';
import { FACT_LANGUAGES, factLanguagesFor } from './local-facts.js';

export const LOCAL_GROUP_PAGES_COLLECTION = 'local-group-pages';

export const INTRO_MAX_LENGTH = 400;
export const POINT_MAX_LENGTH = 120;
export const QUESTION_MAX_LENGTH = 120;
export const ANSWER_MAX_LENGTH = 300;
export const MAX_POINTS = 3;
export const MAX_QUESTIONS = 4;
export const MIN_QUESTIONS_TO_GO_LIVE = 2;
export const MAX_GROUP_SIZE_LIMIT = 2000;

export { FACT_LANGUAGES as PAGE_LANGUAGES, factLanguagesFor as pageLanguagesFor };

// The pages a venue can have, in display order. `type` is the URL segment
// after /groups ('' is the groups page itself).
export const GROUP_PAGE_TYPES = [
  { value: 'hub', type: '', label: 'All groups' },
  { value: 'birthdays', type: 'birthdays', label: 'Birthday parties' },
  { value: 'corporate', type: 'corporate', label: 'Corporate events' },
  { value: 'field-trips', type: 'field-trips', label: 'Field trips' },
  { value: 'private-events', type: 'private-events', label: 'Private events' },
  { value: 'holidays', type: 'holidays', label: 'Holiday parties' },
  { value: 'bachelor-ette', type: 'bachelor-ette', label: 'Bachelor & bachelorette' },
];

export const GROUP_PAGE_VALUES = GROUP_PAGE_TYPES.map((page) => page.value);

export function groupPageLabel(value) {
  return GROUP_PAGE_TYPES.find((page) => page.value === value)?.label ?? String(value || '');
}

/** /manassas/groups for the hub, /manassas/groups/corporate for a type. */
export function groupPagePath(slug, page) {
  const entry = GROUP_PAGE_TYPES.find((candidate) => candidate.value === page);
  if (!entry) return '';
  return entry.type ? `/${slug}/groups/${entry.type}` : `/${slug}/groups`;
}

export function pageKey(slug, page) {
  return `${slug}/${page}`;
}

function clean(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

/** A plain-text problem, or null. Shared by the collection and the CMS form. */
export function plainTextProblem(value, maxLength) {
  const text = clean(value);
  if (/[<>]/.test(text)) return 'Use plain text without < or >.';
  if (/https?:\/\/|www\./i.test(text)) return 'Leave out web addresses. The page links to booking for you.';
  if (text.length > maxLength) return `Keep it under ${maxLength} characters (it has ${text.length}).`;
  return null;
}

function textGroup(group) {
  const source = group && typeof group === 'object' ? group : {};
  const english = clean(source.text);
  const translations = {};
  for (const { code } of FACT_LANGUAGES) {
    const translated = clean(source[code]);
    if (english && translated) translations[code] = translated;
  }
  return { en: english, translations };
}

/**
 * A stored record reduced to what the site needs. Empty boxes are dropped.
 * Returns null for a record without a venue or page.
 */
export function normalizeLocalGroupPage(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const slug = clean(doc.locationSlug);
  const page = clean(doc.page);
  if (!slug || !GROUP_PAGE_VALUES.includes(page)) return null;

  const intro = textGroup(doc.intro);
  const points = (Array.isArray(doc.points) ? doc.points : [])
    .map((row) => textGroup(row?.point))
    .filter((point) => point.en)
    .slice(0, MAX_POINTS);
  const questions = (Array.isArray(doc.questions) ? doc.questions : [])
    .map((row) => ({ q: textGroup(row?.question), a: textGroup(row?.answer) }))
    .filter((row) => row.q.en && row.a.en)
    .slice(0, MAX_QUESTIONS);
  const size = Number(doc.maxGroupSize);

  return {
    slug,
    page,
    path: groupPagePath(slug, page),
    intro,
    points,
    questions,
    maxGroupSize: Number.isInteger(size) && size > 0 ? size : null,
    // The groups page keeps its video, so only group type pages take a photo.
    heroPhoto: page !== 'hub' && groupPagePhoto(doc.heroPhoto) ? doc.heroPhoto : null,
  };
}

/** Why a record is not ready to go live yet, or [] when it is. */
export function groupPageGaps(normalized) {
  if (!normalized) return ['Nothing filled in yet'];
  const gaps = [];
  if (!normalized.intro.en) gaps.push('Add an intro');
  if (normalized.questions.length < MIN_QUESTIONS_TO_GO_LIVE) {
    gaps.push(`Add at least ${MIN_QUESTIONS_TO_GO_LIVE} questions with answers`);
  }
  return gaps;
}

export function groupPageReady(normalized) {
  return groupPageGaps(normalized).length === 0;
}

/** "Intro (Spanish)" for each box the venue's translated pages will show in English. */
export function missingGroupPageTranslations(doc) {
  const normalized = normalizeLocalGroupPage(doc);
  if (!normalized) return [];
  const languages = factLanguagesFor(normalized.slug);
  const labelFor = (code) => FACT_LANGUAGES.find((language) => language.code === code)?.label ?? code;
  const boxes = [
    ['Intro', normalized.intro],
    ...normalized.points.map((point, index) => [`Point ${index + 1}`, point]),
    ...normalized.questions.flatMap((row, index) => [
      [`Question ${index + 1}`, row.q],
      [`Answer ${index + 1}`, row.a],
    ]),
  ];
  return boxes.flatMap(([label, group]) =>
    group.en ? languages.filter((code) => !group.translations[code]).map((code) => `${label} (${labelFor(code)})`) : [],
  );
}
