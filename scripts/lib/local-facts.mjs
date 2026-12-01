// Venue local facts for the site build: where the venue is, parking, getting
// there, who comes, a local tip, the landmark and nearby towns.
//
// The CMS local-facts collection is the source. When the CMS can't be read,
// the same facts are derived from data/locations.json (localFacts, landmark,
// containedIn), so a build without the CMS still renders them.
//
// Text facts carry optional es/nl/fr translations. Elements marked
// data-i18n-fact are translated at the localization step; a fact with no
// translation keeps its English and is reported, like venue hours.
import { normalizeLocalFacts, TEXT_FACTS } from '../../cms/lib/local-facts.js';
import copy from '../../src/data/site/local-facts-copy.json' with { type: 'json' };
import releaseCatalog from '../../src/data/site/local-facts-translations.json' with { type: 'json' };

export { normalizeLocalFacts };
export const FACT_NAMES = TEXT_FACTS.map((fact) => fact.name);

// data/locations.json localFacts item labels and the fact each one becomes.
// Bus parking is about parking, so it joins the parking fact.
const REPO_ITEM_FACTS = {
  Where: 'where',
  Parking: 'parking',
  Buses: 'parking',
  'Getting here': 'transit',
  'Who comes': 'goodFor',
};

function clean(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

/**
 * A location record's facts from data/locations.json, in the CMS shape.
 * `translationsByLocale` maps a locale to an English → translation catalog
 * (the site's page-i18n tables), used to carry existing translations over.
 */
export function repoLocalFacts(location, translationsByLocale = {}) {
  if (!location?.slug) return null;
  const facts = {};
  const parts = {};
  for (const item of location.localFacts?.items ?? []) {
    const name = REPO_ITEM_FACTS[clean(item?.label)];
    const text = clean(item?.text);
    if (!name || !text) continue;
    (parts[name] ??= []).push(text);
  }
  const translations = {};
  for (const [name, texts] of Object.entries(parts)) {
    facts[name] = texts.join(' ');
    for (const [locale, catalog] of Object.entries(translationsByLocale)) {
      const translated = texts.map((text) => clean(catalog?.[text]));
      if (translated.every(Boolean)) (translations[locale] ??= {})[name] = translated.join(' ');
    }
  }

  const inside = clean(location.containedIn) || clean(location.localFacts?.containedIn);
  const landmark = clean(location.landmark) || inside;
  return {
    slug: location.slug,
    facts,
    translations,
    landmark: landmark || null,
    landmarkIsInside: Boolean(landmark) && Boolean(inside) && inside === landmark,
    nearbyTowns: (location.localFacts?.areaServed ?? []).map(clean).filter(Boolean),
  };
}

function hasAnyFact(entry) {
  return Boolean(entry && (Object.keys(entry.facts).length || entry.landmark || entry.nearbyTowns.length));
}

/**
 * Merge local facts into the location records. `cmsEntries` are normalized CMS
 * records (approved only); a venue without one falls back to its repo facts.
 * The merged values feed every consumer: the Visiting section and questions
 * (venueFacts), schema containedInPlace (containedIn) and areaServed, the AI
 * files and About page (landmark).
 */
export function applyLocalFacts(locations, cmsEntries = [], translationsByLocale = {}) {
  const fromCms = new Map((cmsEntries || []).filter(Boolean).map((entry) => [entry.slug, entry]));
  return locations.map((location) => {
    const entry = fromCms.get(location.slug) ?? repoLocalFacts(location, translationsByLocale);
    const merged = { ...location };
    delete merged.venueFacts;
    if (!entry) return merged;

    if (entry.landmark) merged.landmark = entry.landmark;
    else delete merged.landmark;

    const container = entry.landmarkIsInside ? entry.landmark : null;
    if (container) merged.containedIn = container;
    else delete merged.containedIn;

    if (entry.nearbyTowns.length) merged.areaServed = entry.nearbyTowns;
    else delete merged.areaServed;

    if (merged.localFacts) {
      merged.localFacts = { ...merged.localFacts };
      if (container) merged.localFacts.containedIn = container;
      else delete merged.localFacts.containedIn;
      if (entry.nearbyTowns.length) merged.localFacts.areaServed = entry.nearbyTowns;
      else delete merged.localFacts.areaServed;
    }

    if (hasAnyFact(entry) && Object.keys(entry.facts).length) {
      merged.venueFacts = { facts: entry.facts, translations: entry.translations };
    }
    return merged;
  });
}

/** A label or question around the facts, in one language. */
export function factCopy(key, locale, name = '') {
  const template = copy[locale]?.[key] ?? copy.en[key] ?? '';
  return template.replaceAll('{name}', name);
}

/**
 * English → `locale` for everything marked data-i18n-fact on the given
 * locations' pages: labels and questions (always translated) and the facts
 * (translated when the CMS has a translation). `missing` lists facts that will
 * show in English.
 */
export function factTranslations(locations, locale, catalog = releaseCatalog) {
  const map = new Map();
  const missing = [];
  if (!copy[locale]) return { map, missing };
  for (const location of locations) {
    const name = location?.name || '';
    for (const key of Object.keys(copy.en)) {
      map.set(factCopy(key, 'en', name), factCopy(key, locale, name));
    }
    const venueFacts = location?.venueFacts;
    if (!venueFacts) continue;
    for (const [field, english] of Object.entries(venueFacts.facts || {})) {
      // A translation typed in the CMS wins; otherwise the release catalog.
      const translated = clean(venueFacts.translations?.[locale]?.[field]) || clean(catalog?.[locale]?.[english]);
      if (translated) map.set(english, translated);
      else missing.push(`${location.slug} ${field}`);
    }
  }
  return { map, missing };
}

const MARKED_ELEMENT = /(<([a-z][\w:-]*)\b[^>]*\sdata-i18n-fact(?:=(["'])[^"']*\3)?[^>]*>)([^<]*)(<\/\2>)/gi;

function decodeEntities(value) {
  return String(value)
    .replace(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function htmlEscape(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Translates every data-i18n-fact element. Text with no translation keeps its
 * English and is added to `untranslated` (a Set) for the build report.
 */
export function localizeFactCopy(html, map, untranslated = null) {
  if (!map?.size) return html;
  return String(html).replace(MARKED_ELEMENT, (full, open, _tag, _quote, body, close) => {
    const source = decodeEntities(body).replace(/\s+/g, ' ').trim();
    if (!source) return full;
    const translated = map.get(source);
    if (!translated) {
      untranslated?.add(source);
      return full;
    }
    const leading = body.match(/^\s*/)[0];
    const trailing = body.match(/\s*$/)[0];
    return `${open}${leading}${htmlEscape(translated)}${trailing}${close}`;
  });
}

/**
 * Approved facts that still need a translation before release: for each
 * venue, every text fact in each of its site's languages that has no
 * translation in the CMS or in the release catalog.
 */
export function missingFactTranslations(entries, languagesFor, catalog = releaseCatalog) {
  const missing = [];
  for (const entry of entries || []) {
    for (const [field, english] of Object.entries(entry?.facts || {})) {
      const source = clean(english);
      if (!source) continue;
      for (const locale of languagesFor(entry.slug)) {
        if (clean(entry.translations?.[locale]?.[field]) || clean(catalog?.[locale]?.[source])) continue;
        missing.push({ slug: entry.slug, field, locale, english: source });
      }
    }
  }
  return missing;
}
