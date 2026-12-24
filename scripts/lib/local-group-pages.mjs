// Local group pages at build time. Every venue whose local facts are shown gets its
// own copy of each group page, with its facts answering the "varies by location"
// lines and, where approved, the page's note and hero photo from the CMS collection
// local-group-pages. Whether a copy is its own page for Google, or points Google at
// the national page, follows cms/lib/local-group-pages.js (groupPageIndexable).
// Venues without shown facts keep the shared group page behind their prefix.
//
// generate-public-locations writes the pages to public/data/local-group-pages.json
// at the start of the build; the Astro pages, the sitemap and the localization step
// all read that one file.
import fs from 'node:fs';
import path from 'node:path';

import {
  GROUP_PAGE_TYPES,
  groupPageIndexable,
  groupPagePath,
  normalizeLocalGroupPage,
  pageLanguagesFor,
} from '../../cms/lib/local-group-pages.js';
import copy from '../../src/data/site/local-group-pages-copy.json' with { type: 'json' };
import priceFile from '../../src/data/site/venue-prices.json' with { type: 'json' };

// Resolved from the working directory: every build step runs from the repository
// root, and the Astro build bundles this module elsewhere, so import.meta.url would
// point into the build output.
export const LOCAL_GROUP_PAGES_FILE = path.join(process.cwd(), 'public', 'data', 'local-group-pages.json');

export { GROUP_PAGE_TYPES, groupPagePath, pageLanguagesFor };

function clean(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

/**
 * The venue group pages this build makes: every page in GROUP_PAGE_TYPES for each venue whose local
 * facts are shown (`locations` as written by applyLocalFacts, so a venue has
 * venueFacts only when the switch is on and its facts are approved). An approved CMS
 * record adds the page's note and hero photo. `indexable` says whether the page is its
 * own page for Google.
 */
export function groupPagesForBuild(docs, locations) {
  const approved = new Map(
    (Array.isArray(docs) ? docs : [])
      .filter((doc) => doc?.published === true)
      .map(normalizeLocalGroupPage)
      .filter(Boolean)
      .map((entry) => [`${entry.slug}/${entry.page}`, entry]),
  );
  const pages = [];
  for (const location of locations || []) {
    const facts = location?.venueFacts?.facts;
    if (!facts || !Object.keys(facts).length || location.status !== 'open') continue;
    for (const { value: page } of GROUP_PAGE_TYPES) {
      const record = approved.get(`${location.slug}/${page}`);
      const note = record?.note ?? { en: '', translations: {} };
      pages.push({
        slug: location.slug,
        page,
        path: groupPagePath(location.slug, page),
        note,
        heroPhoto: record?.heroPhoto ?? null,
        indexable: groupPageIndexable({ page, note: note.en, facts }),
      });
    }
  }
  return pages;
}

export function writeLocalGroupPages(entries, file = LOCAL_GROUP_PAGES_FILE) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify({ pages: entries }, null, 2)}\n`, 'utf8');
}

/** The pages written at the start of this build, or none when the file is missing. */
export function readLocalGroupPages(file = LOCAL_GROUP_PAGES_FILE) {
  try {
    const document = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(document?.pages) ? document.pages : [];
  } catch {
    return [];
  }
}

function fill(template, values) {
  return String(template ?? '').replace(/\{(\w+)\}/g, (match, key) => (key in values ? String(values[key]) : match));
}

/** "Manassas, VA" in English; translated town names for the EU venues. */
export function placeName(location, locale = 'en') {
  const town = copy.placeNames?.[locale]?.[location.slug] || location.shortName || location.name;
  const state = clean(location.address?.state);
  return state ? `${town}, ${state}` : town;
}

/** One piece of wording for a venue page in a locale (English when there is no translation). */
export function groupPageCopy(key, { location, locale = 'en', page = 'hub' }) {
  const strings = copy[locale] || copy.en;
  // A page can have its own wording for a line, such as metaDescription for date-night.
  const own = strings.pageOverrides?.[page]?.[key] ?? copy.en.pageOverrides?.[page]?.[key];
  const template = own ?? strings[key] ?? copy.en[key];
  return fill(template, {
    name: location.name,
    page: strings.pages?.[page] ?? copy.en.pages[page],
    pageTitle: strings.pageTitles?.[page] ?? copy.en.pageTitles[page],
    place: placeName(location, locale),
  });
}

const SYMBOLS = { USD: '$', EUR: '€' };

/** The venue's lowest ticket price, formatted ("$32.95"), or '' when it has none. */
export function lowestTicketPrice(location) {
  const entry = priceFile.venues?.[location?.slug];
  if (!entry || location.status !== 'open' || !entry.sessions?.length) return '';
  const lowest = Math.min(...entry.sessions.map((session) => Number(session.price)));
  if (!Number.isFinite(lowest)) return '';
  return `${SYMBOLS[entry.currency] ?? `${entry.currency} `}${lowest.toFixed(2)}`;
}

/** "Tickets at Time Mission Manassas start at $32.95 per guest. …", or '' without a price. */
export function pricesLine(location, locale = 'en') {
  const price = lowestTicketPrice(location);
  if (!price) return '';
  const strings = copy[locale] || copy.en;
  return fill(strings.pricesLine ?? copy.en.pricesLine, { name: location.name, price });
}

/** Wording with the venue's landmark ("Inside Manassas Mall"), or '' without one. */
export function landmarkLine(location, locale = 'en') {
  const landmark = clean(location?.landmark);
  if (!landmark) return '';
  const strings = copy[locale] || copy.en;
  const key = location.containedIn ? 'insideLandmark' : 'nearLandmark';
  return fill(strings[key] ?? copy.en[key], { landmark });
}

const LABEL_KEYS = ['heroLine', 'noteLabel', 'gettingHereTitle'];

/**
 * English → locale for everything marked data-i18n-fact on the venue group pages that
 * is not a local fact (those are translated with the facts): the labels, the price and
 * landmark lines, and each approved note that has a translation. `missing` lists notes
 * that will show in English.
 */
export function groupPageTranslations(entries, locations, locale) {
  const map = new Map();
  const missing = [];
  if (!copy[locale] || locale === 'en') return { map, missing };
  const bySlug = new Map((locations || []).map((location) => [location.slug, location]));
  for (const entry of entries || []) {
    const location = bySlug.get(entry.slug);
    if (!location) continue;
    for (const key of LABEL_KEYS) {
      map.set(groupPageCopy(key, { location, page: entry.page }), groupPageCopy(key, { location, locale, page: entry.page }));
    }
    for (const line of [pricesLine, landmarkLine]) {
      const english = line(location);
      if (english) map.set(english, line(location, locale));
    }
    const english = clean(entry.note?.en);
    if (!english) continue;
    const translated = clean(entry.note.translations?.[locale]);
    if (translated) map.set(english, translated);
    else missing.push({ slug: entry.slug, page: entry.page, english });
  }
  return { map, missing };
}

/**
 * The page-i18n.json route entries for every venue's local group pages: the page
 * title and description in each language the venue's site publishes. Written by
 * scripts/generate-group-page-i18n.mjs so a page that goes local from the CMS never
 * needs a code change for its head to be translated.
 */
export function groupPageHeadTranslations(locations) {
  const routes = {};
  for (const location of locations || []) {
    for (const { value: page } of GROUP_PAGE_TYPES) {
      const route = {};
      for (const locale of pageLanguagesFor(location.slug)) {
        route[locale] = {
          [groupPageCopy('metaTitle', { location, page })]: groupPageCopy('metaTitle', { location, locale, page }),
          [groupPageCopy('metaDescription', { location, page })]: groupPageCopy('metaDescription', { location, locale, page }),
        };
      }
      routes[groupPagePath(location.slug, page)] = route;
    }
  }
  return routes;
}
