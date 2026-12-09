// Local facts: short, venue-specific visitor facts (where it is, parking,
// getting there, who comes, a local tip, nearby towns). The public site shows
// them in a "Visiting <venue>" section and FAQ answers on the venue page, and
// uses the landmark and nearby towns in its search data. The group facts
// (largest group, food & cake, event space) answer the "varies by location"
// lines on the venue's group pages.
//
// Each text fact has English plus optional translations for the languages the
// venue's site is published in. A blank translation shows the English.
import { LOCATION_DETAIL_OPTIONS } from './location-details-options.js';

export const LOCAL_FACTS_COLLECTION = 'local-facts';
export const LANDMARK_MAX_LENGTH = 80;
export const MAX_NEARBY_TOWNS = 12;

// Venues on timemission.eu; every other venue is on timemission.com.
export const EU_VENUES = new Set(['antwerp', 'brussels', 'eindhoven']);

export const FACT_LANGUAGES = [
  { code: 'es', label: 'Spanish' },
  { code: 'nl', label: 'Dutch' },
  { code: 'fr', label: 'French' },
];

/** The translation languages a venue's site publishes, besides English. */
export function factLanguagesFor(slug) {
  return EU_VENUES.has(slug) ? ['nl', 'fr', 'es'] : ['es'];
}

// The text facts, in display order. `name` is the field name in the CMS and
// in the site build.
export const TEXT_FACTS = [
  {
    name: 'where',
    maxLength: 160,
    label: 'Where it is',
    example: 'Inside the mall on the upper level, next to the food court.',
  },
  {
    name: 'parking',
    maxLength: 160,
    label: 'Parking',
    example: 'Parking is free in the mall lots.',
  },
  {
    name: 'transit',
    maxLength: 200,
    label: 'Getting here',
    example: 'Five minutes from the highway. Bus 12 stops at the main entrance.',
  },
  {
    name: 'goodFor',
    maxLength: 200,
    label: 'Who comes',
    example: 'Families, birthday groups, school trips and work teams from across the area.',
  },
  {
    name: 'localTip',
    maxLength: 160,
    label: 'Local tip',
    example: 'Make a night of it with dinner at the restaurants by the entrance.',
  },
  // For the group pages: each answers a "varies by location" line there.
  {
    name: 'largestGroup',
    maxLength: 160,
    label: 'Largest group',
    example: 'Groups of up to 60 can play at once, and full-venue buyouts take up to 120.',
    forGroups: true,
  },
  {
    name: 'foodAndCake',
    maxLength: 180,
    label: 'Food & cake',
    example: 'Pizza and drinks can be added to any party. You are welcome to bring a cake.',
    forGroups: true,
  },
  {
    name: 'eventSpace',
    maxLength: 180,
    label: 'Party or event space',
    example: 'A private party room seats up to 30 for cake and food before or after you play.',
    forGroups: true,
  },
];

export const TEXT_FACT_NAMES = TEXT_FACTS.map((fact) => fact.name);

// Translations run longer than English (Spanish and French by a quarter or
// more), so they get 40% more room, rounded up to the next 10.
export function translatedMaxLength(englishMax) {
  return Math.ceil((englishMax * 1.4) / 10) * 10;
}

/** The character limit for one fact in one language ('en' or a translation code). */
export function factMaxLength(name, language = 'en') {
  const fact = TEXT_FACTS.find((candidate) => candidate.name === name);
  if (!fact) throw new Error(`Unknown local fact: ${name}`);
  return language === 'en' ? fact.maxLength : translatedMaxLength(fact.maxLength);
}

export function venueLabel(slug) {
  const option = LOCATION_DETAIL_OPTIONS.find((entry) => entry.value === slug);
  return option ? option.label.replace('Time Mission ', '') : String(slug || '');
}

function clean(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

/**
 * A stored local-facts record reduced to what the site needs: English text,
 * translations, landmark and nearby towns. Empty values are dropped.
 */
export function normalizeLocalFacts(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const slug = clean(doc.locationSlug);
  if (!slug) return null;

  const facts = {};
  const translations = {};
  for (const name of TEXT_FACT_NAMES) {
    const group = doc[name] && typeof doc[name] === 'object' ? doc[name] : {};
    const english = clean(group.text);
    if (!english) continue;
    facts[name] = english;
    for (const { code } of FACT_LANGUAGES) {
      const translated = clean(group[code]);
      if (translated) (translations[code] ??= {})[name] = translated;
    }
  }

  const landmark = clean(doc.landmark);
  const nearbyTowns = (Array.isArray(doc.nearbyTowns) ? doc.nearbyTowns : [])
    .map((row) => clean(typeof row === 'string' ? row : row?.name))
    .filter(Boolean);

  return {
    slug,
    facts,
    translations,
    landmark: landmark || null,
    landmarkIsInside: Boolean(landmark) && doc.landmarkIsInside === true,
    nearbyTowns,
  };
}

/** "Parking (Spanish)" for each fact the venue's translated pages will show in English. */
export function missingFactTranslations(doc) {
  const normalized = normalizeLocalFacts(doc);
  if (!normalized) return [];
  const languages = factLanguagesFor(normalized.slug);
  return TEXT_FACTS.flatMap(({ label, name }) => {
    if (!normalized.facts[name]) return [];
    return languages
      .filter((code) => !normalized.translations[code]?.[name])
      .map((code) => `${label} (${FACT_LANGUAGES.find((language) => language.code === code)?.label ?? code})`);
  });
}
