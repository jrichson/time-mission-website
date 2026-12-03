// Local group pages at build time. The CMS collection local-group-pages holds each
// venue's intro, points and questions; the build turns a page local only when its
// record is approved and ready (cms/lib/local-group-pages.js). Everything else keeps
// the shared group page that every venue serves behind its prefix.
//
// generate-public-locations writes the approved, ready pages to
// public/data/local-group-pages.json at the start of the build; the Astro pages,
// the sitemap and the localization step all read that one file.
import fs from 'node:fs';
import path from 'node:path';

import {
  GROUP_PAGE_TYPES,
  groupPagePath,
  groupPageReady,
  normalizeLocalGroupPage,
  pageLanguagesFor,
} from '../../cms/lib/local-group-pages.js';
import copy from '../../src/data/site/local-group-pages-copy.json' with { type: 'json' };

// Resolved from the working directory: every build step runs from the repository
// root, and the Astro build bundles this module elsewhere, so import.meta.url would
// point into the build output.
export const LOCAL_GROUP_PAGES_FILE = path.join(process.cwd(), 'public', 'data', 'local-group-pages.json');

export { GROUP_PAGE_TYPES, groupPagePath, pageLanguagesFor };

function clean(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

/** Approved CMS records reduced to the pages that go local. */
export function readyGroupPages(docs) {
  return (Array.isArray(docs) ? docs : [])
    .filter((doc) => doc?.published === true)
    .map(normalizeLocalGroupPage)
    .filter((entry) => entry && groupPageReady(entry));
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
  return String(template).replace(/\{(\w+)\}/g, (match, key) => (key in values ? String(values[key]) : match));
}

/** "Manassas, VA" in English; translated town names for the EU venues. */
export function placeName(location, locale = 'en') {
  const town = copy.placeNames?.[locale]?.[location.slug] || location.shortName || location.name;
  const state = clean(location.address?.state);
  return state ? `${town}, ${state}` : town;
}

/** One piece of wording for a venue page in a locale (English when there is no translation). */
export function groupPageCopy(key, { location, locale = 'en', page = 'hub', count = '' }) {
  const strings = copy[locale] || copy.en;
  const template = strings[key] ?? copy.en[key];
  return fill(template, {
    count,
    name: location.name,
    page: strings.pages?.[page] ?? copy.en.pages[page],
    pageTitle: strings.pageTitles?.[page] ?? copy.en.pageTitles[page],
    place: placeName(location, locale),
  });
}

const LABEL_KEYS = ['answerTitle', 'heroLine', 'pointsTitle', 'questionsTitle'];

/**
 * English → locale for everything marked data-i18n-fact on the local group pages:
 * the labels around the CMS text, and the CMS text that has a translation.
 * `missing` lists CMS text that will show in English.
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
    if (entry.maxGroupSize) {
      map.set(
        groupPageCopy('largestGroup', { location, page: entry.page, count: entry.maxGroupSize }),
        groupPageCopy('largestGroup', { location, locale, page: entry.page, count: entry.maxGroupSize }),
      );
    }
    const boxes = [entry.intro, ...entry.points, ...entry.questions.flatMap((row) => [row.q, row.a])];
    for (const box of boxes) {
      const english = clean(box?.en);
      if (!english) continue;
      const translated = clean(box.translations?.[locale]);
      if (translated) map.set(english, translated);
      else missing.push({ slug: entry.slug, page: entry.page, english });
    }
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
