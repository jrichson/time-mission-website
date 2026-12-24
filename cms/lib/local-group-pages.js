// Local group pages: a venue's versions of the national group pages
// (/<venue>/groups and /<venue>/groups/<type>).
//
// A venue page is the national page with the venue's local facts answering each
// "varies by location" line (largest group, food & cake, party or event space,
// parking, prices), so the facts are typed once in Local facts and reused on every
// page. The record here only adds what is specific to one page: an optional short
// note and a hero photo. One record per venue and page.
//
// Every venue whose local facts are shown gets all its group pages. A page is its own
// page for Google (self-canonical, in the sitemap) only when it says something the
// national page does not: the groups page once the venue has facts, a group type page
// once it has an approved note and at least one fact that answers a line on it.
// Otherwise its canonical is the national page.
import { groupPagePhoto } from './group-page-photos.js';
import { FACT_LANGUAGES, factLanguagesFor, translatedMaxLength } from './local-facts.js';

export { translatedMaxLength };

export const LOCAL_GROUP_PAGES_COLLECTION = 'local-group-pages';

export const NOTE_MAX_LENGTH = 200;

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
  { value: 'team-building', type: 'team-building', label: 'Team building' },
  { value: 'family-gatherings', type: 'family-gatherings', label: 'Family gatherings' },
  { value: 'youth-groups', type: 'youth-groups', label: 'Youth groups & camps' },
  { value: 'date-night', type: 'date-night', label: 'Date night' },
  { value: 'bus-tours', type: 'bus-tours', label: 'Bus tours' },
];

export const GROUP_PAGE_VALUES = GROUP_PAGE_TYPES.map((page) => page.value);

// The local facts that answer a "varies by location" line on each page (the
// data-tm-local-slot marks in src/partials). A group type page needs one of these
// filled, plus its note, to be its own page for Google. Parking and prices also
// show on every page but are not counted: they say nothing about the event.
export const PAGE_FACTS = {
  hub: ['eventSpace'],
  birthdays: ['largestGroup', 'foodAndCake', 'eventSpace'],
  corporate: ['largestGroup', 'foodAndCake'],
  'field-trips': ['largestGroup', 'foodAndCake'],
  'private-events': ['largestGroup', 'foodAndCake'],
  holidays: ['largestGroup', 'foodAndCake', 'eventSpace'],
  'bachelor-ette': ['foodAndCake'],
  'team-building': ['foodAndCake'],
  'family-gatherings': ['largestGroup', 'foodAndCake', 'eventSpace'],
  'youth-groups': ['largestGroup', 'foodAndCake', 'eventSpace'],
  'date-night': ['foodAndCake'],
  'bus-tours': ['largestGroup', 'foodAndCake'],
};

// What a good note says on each page: something true of this event at this venue
// that the facts and the national copy do not already cover.
export const NOTE_PROMPTS = {
  hub: 'What groups of every kind should know about this venue.',
  birthdays: 'For example: a party table near the food court, or quieter weekday mornings for younger kids.',
  corporate: 'For example: weekday daytime slots for teams, or a meeting space before you play.',
  'field-trips': 'For example: how school buses unload, or a lunch spot that fits a class.',
  'private-events': 'For example: what a full-venue buyout includes here.',
  holidays: 'For example: when December evenings book up, or a gift exchange space.',
  'bachelor-ette': 'For example: bars and restaurants a short walk away.',
  'team-building': 'For example: a debrief spot after the session, or weekday times that suit teams.',
  'family-gatherings': 'For example: what suits grandparents and small kids here, or where a big family can sit together.',
  'youth-groups': 'For example: where leaders can wait, or camp-friendly weekday times.',
  'date-night': 'For example: restaurants or a cinema a short walk away.',
  'bus-tours': 'For example: where coaches drop off and wait, or how a tour group checks in.',
};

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
  if (text.length > maxLength) return `Keep it to ${maxLength} characters (it has ${text.length}).`;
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
 * A stored record reduced to what the site needs. Returns null for a record without a
 * venue or page.
 */
export function normalizeLocalGroupPage(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const slug = clean(doc.locationSlug);
  const page = clean(doc.page);
  if (!slug || !GROUP_PAGE_VALUES.includes(page)) return null;
  return {
    slug,
    page,
    path: groupPagePath(slug, page),
    note: textGroup(doc.note),
    // The groups page keeps its video, so only group type pages take a photo.
    heroPhoto: page !== 'hub' && groupPagePhoto(doc.heroPhoto) ? doc.heroPhoto : null,
  };
}

/** The facts (by name) that answer a line on this page, from a venue's filled facts. */
export function answeringFacts(page, facts) {
  const filled = facts && typeof facts === 'object' ? facts : {};
  return (PAGE_FACTS[page] ?? []).filter((name) => clean(filled[name]));
}

/**
 * Whether a venue page is its own page for Google. `facts` are the venue's shown local
 * facts (English text by name); `note` is the approved note, or empty.
 */
export function groupPageIndexable({ page, note, facts }) {
  const filled = facts && typeof facts === 'object' ? facts : {};
  if (page === 'hub') return Object.values(filled).some((value) => clean(value));
  return Boolean(clean(note)) && answeringFacts(page, filled).length > 0;
}

/** Why a venue page shares the national page's place on Google, or [] when it does not. */
export function groupPageIndexGaps({ page, note, facts }) {
  if (groupPageIndexable({ page, note, facts })) return [];
  if (page === 'hub') return ['Fill in the venue\'s local facts'];
  const gaps = [];
  if (!clean(note)) gaps.push('Add a note and approve it');
  if (!answeringFacts(page, facts).length) gaps.push('Fill in one of the local facts this page answers');
  return gaps;
}

/** The words a note should not repeat, because the page already shows them. */
export function noteRepeats(note, { address = '', landmark = '' } = {}) {
  const text = clean(note).toLowerCase();
  if (!text) return [];
  const found = [];
  const street = clean(address).toLowerCase();
  if ((street && text.includes(street)) || /\b\d{2,5}\s+[a-z]+\s+(rd|road|st|street|ave|avenue|dr|drive|blvd|lane|ln|pkwy|way)\b/.test(text)) {
    found.push('the address');
  }
  if (landmark && text.includes(clean(landmark).toLowerCase())) found.push(`"${clean(landmark)}"`);
  if (/\bpark(ing)?\b/.test(text)) found.push('parking');
  if (/\b2\s*(to|-|–)\s*[45]\b|\bteams? of\b/.test(text)) found.push('team size');
  if (/\b25\+?\s*(interactive\s+)?(mission\s+)?rooms?\b|\b25\+/.test(text)) found.push('the number of rooms');
  return found;
}

function words(text) {
  return new Set(clean(text).toLowerCase().match(/[a-z0-9']+/g) ?? []);
}

/** How alike two notes are (0 to 1), by the words they share. */
export function noteSimilarity(a, b) {
  const left = words(a);
  const right = words(b);
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / (left.size + right.size - shared);
}

export const NOTE_SIMILARITY_LIMIT = 0.6;

/** "Note (Spanish)" when the venue's translated pages will show the note in English. */
export function missingGroupPageTranslations(doc) {
  const normalized = normalizeLocalGroupPage(doc);
  if (!normalized || !normalized.note.en) return [];
  const labelFor = (code) => FACT_LANGUAGES.find((language) => language.code === code)?.label ?? code;
  return factLanguagesFor(normalized.slug)
    .filter((code) => !normalized.note.translations[code])
    .map((code) => `Note (${labelFor(code)})`);
}
