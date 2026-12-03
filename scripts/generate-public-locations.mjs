#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PAYLOAD_FETCH_TIMEOUT_MS, validatedCmsOriginBase } from './lib/payload-origin.mjs';
import { isInternalLocation, publicLocationsForProfile, resolveSiteProfile } from '../config/site-profiles.mjs';
import { applyLocalFacts, normalizeLocalFacts } from './lib/local-facts.mjs';
import { groupPagesForBuild, writeLocalGroupPages } from './lib/local-group-pages.mjs';
import pageI18n from '../src/data/site/page-i18n.json' with { type: 'json' };

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const baseLocationsPath = path.join(root, 'data', 'locations.json');
const publicLocationsPath = path.join(root, 'public', 'data', 'locations.json');

const LOCATION_HOUR_DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TIME_24_HOUR_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const GROUP_FORM_KEY_PATTERN = /^[a-z0-9-]+$/;
const INTERNAL_PUBLIC_PATH_PATTERN = /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/;
const MISSION_ID_PATTERN = /^\d{4}$/;
const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const EXTERNAL_LINK_FIELDS = ['externalUrl', 'bookingUrl', 'rollerCheckoutUrl', 'giftCardUrl', 'waiverUrl'];

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function cleanNullableString(value) {
  const cleaned = cleanString(value);
  return cleaned || undefined;
}

function cleanTime(value) {
  const cleaned = cleanString(value);
  return TIME_24_HOUR_PATTERN.test(cleaned) ? cleaned : undefined;
}

function cleanHttpsUrl(value) {
  const cleaned = cleanString(value);
  if (!cleaned || cleaned.length > 2048 || /[<>"'\\\s]/.test(cleaned)) return '';

  try {
    const url = new URL(cleaned);
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    return cleaned;
  } catch {
    return '';
  }
}

function cleanGroupFormUrl(value) {
  const cleaned = cleanString(value);
  if (!cleaned || cleaned.length > 2048 || /[<>"'\\\s]/.test(cleaned)) return '';
  if (INTERNAL_PUBLIC_PATH_PATTERN.test(cleaned)) return cleaned;
  return cleanHttpsUrl(cleaned);
}

function cmsOriginFromEnv() {
  for (const key of ['PAYLOAD_CMS_ORIGIN', 'PAYLOAD_PUBLIC_CMS_ORIGIN']) {
    const value = cleanString(process.env[key]).replace(/\/+$/, '');
    if (value) return value;
  }
  return '';
}

function cmsBuildStrict() {
  return /^1|true$/i.test(cleanString(process.env.PAYLOAD_CMS_BUILD_STRICT));
}

function locationDetailsUrl(origin) {
  const url = new URL('/api/location-details', `${origin}/`);
  url.searchParams.set('limit', '250');
  url.searchParams.set('depth', '0');
  url.searchParams.sort();
  return url;
}

function localFactsUrl(origin) {
  const url = new URL('/api/local-facts', `${origin}/`);
  url.searchParams.set('limit', '250');
  url.searchParams.set('depth', '0');
  url.searchParams.set('where[published][equals]', 'true');
  url.searchParams.sort();
  return url;
}

function localGroupPagesUrl(origin) {
  const url = new URL('/api/local-group-pages', `${origin}/`);
  url.searchParams.set('limit', '500');
  url.searchParams.set('depth', '0');
  url.searchParams.set('where[published][equals]', 'true');
  url.searchParams.sort();
  return url;
}

/**
 * The venue group pages for this site's venues, written for the Astro pages, the
 * sitemap and the localization step. Only venues whose local facts are shown get
 * them (`locations` carry venueFacts then); with local facts off the file lists none
 * and every venue keeps the shared pages. Approved CMS records add notes and photos.
 */
export async function generateLocalGroupPages({ origin = cmsOriginFromEnv(), locations } = {}) {
  const docs = await fetchCmsDocs(origin, localGroupPagesUrl, 'group pages', { missingIsNull: true, notFoundIsMissing: true });
  const profile = resolveSiteProfile(process.env);
  const internal = new Set((locations || []).filter((location) => isInternalLocation(location, profile)).map((location) => location.slug));
  const pages = groupPagesForBuild(docs ?? [], (locations || []).filter((location) => internal.has(location.slug)));
  writeLocalGroupPages(pages);
  const own = pages.filter((entry) => entry.indexable).length;
  console.log(`[group-pages] ${pages.length} venue group page(s) for this site, ${own} of them their own page for Google.`);
  return pages;
}

// English -> translation for each locale, from the site's page translation
// tables. Used only when facts come from data/locations.json.
function pageTranslationsByLocale() {
  const byLocale = {};
  for (const locale of ['es', 'nl', 'fr']) {
    byLocale[locale] = {
      ...(pageI18n?.translations?.[locale] || {}),
      ...(pageI18n?._profiles?.us?.translations?.[locale] || {}),
      ...(pageI18n?._profiles?.eu?.translations?.[locale] || {}),
    };
  }
  return byLocale;
}

function readLocationsDocument() {
  return JSON.parse(fs.readFileSync(baseLocationsPath, 'utf8'));
}

function addressPatchForDoc(doc) {
  const address = doc?.address;
  if (!address) return null;

  const city = cleanString(address.city);
  const country = cleanString(address.country);
  if (!city || !country) return null;

  return {
    line1: cleanString(address.line1),
    line2: cleanNullableString(address.line2),
    city,
    state: cleanString(address.state),
    zip: cleanString(address.zip),
    country,
  };
}

function mapUrlForAddress(address) {
  const query = [
    address.line1,
    address.line2,
    address.city,
    address.state,
    address.zip,
    address.country,
  ]
    .map(cleanString)
    .filter(Boolean)
    .join(' ');

  return query ? `https://maps.google.com/?q=${encodeURIComponent(query)}` : '';
}

function hoursPatchForDoc(doc) {
  const hours = doc?.hours;
  if (!hours) return null;

  const patch = {};
  for (const day of LOCATION_HOUR_DAY_KEYS) {
    const row = hours[day];
    const label = cleanString(row?.label);
    if (!label) continue;

    const open = cleanTime(row?.open);
    const close = cleanTime(row?.close);
    patch[day] = {
      label,
      ...(open ? { open } : {}),
      ...(close ? { close } : {}),
    };
  }

  return Object.keys(patch).length > 0 ? patch : null;
}

function groupFormUrlsPatchForDoc(doc) {
  const rows = Array.isArray(doc?.groupFormUrls) ? doc.groupFormUrls : [];
  if (rows.length === 0) return null;

  const patch = {};
  for (const row of rows) {
    const formKey = cleanString(row?.formKey);
    const url = cleanGroupFormUrl(row?.url);
    if (!GROUP_FORM_KEY_PATTERN.test(formKey) || !url) continue;
    patch[formKey] = url;
  }

  return Object.keys(patch).length > 0 ? patch : null;
}

function externalLinksPatchForDoc(doc) {
  const externalLinks = doc?.externalLinks;
  const patch = {};
  if (externalLinks && typeof externalLinks === 'object') {
    for (const field of EXTERNAL_LINK_FIELDS) {
      const url = cleanHttpsUrl(externalLinks[field]);
      if (url) patch[field] = url;
    }
  }

  const groupFormUrls = groupFormUrlsPatchForDoc(doc);
  if (groupFormUrls) patch.groupFormUrls = groupFormUrls;

  return Object.keys(patch).length > 0 ? patch : null;
}

function hiddenMissionIdsPatchForDoc(doc) {
  if (!Array.isArray(doc?.hiddenMissionIds)) return null;

  return Array.from(new Set(doc.hiddenMissionIds
    .map((row) => cleanString(row?.missionId))
    .filter((missionId) => MISSION_ID_PATTERN.test(missionId))));
}

function specialHoursPatchForDoc(doc) {
  if (!Array.isArray(doc?.specialHours)) return null;

  const byDate = new Map();
  for (const row of doc.specialHours) {
    const date = cleanString(row?.date);
    const name = cleanString(row?.name);
    const label = cleanString(row?.label);
    if (!CALENDAR_DATE_PATTERN.test(date) || !name || !label) continue;

    const parsedDate = new Date(`${date}T00:00:00.000Z`);
    if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) continue;

    const open = cleanTime(row?.open);
    const close = cleanTime(row?.close);
    byDate.set(date, {
      date,
      name,
      label,
      ...(open ? { open } : {}),
      ...(close ? { close } : {}),
    });
  }

  return [...byDate.values()].sort((left, right) => left.date.localeCompare(right.date));
}

function patchForDoc(doc) {
  if (!doc || doc.published !== true || !cleanString(doc.locationSlug)) return null;

  const address = addressPatchForDoc(doc);
  const hours = hoursPatchForDoc(doc);
  const externalLinks = externalLinksPatchForDoc(doc);
  const hiddenMissionIds = hiddenMissionIdsPatchForDoc(doc);
  const specialHours = specialHoursPatchForDoc(doc);
  if (!address && !hours && !externalLinks && hiddenMissionIds == null && specialHours == null) return null;

  return {
    ...(address ? { address } : {}),
    ...(address ? { mapUrl: mapUrlForAddress(address) } : {}),
    ...(hours ? { hours } : {}),
    ...(externalLinks ? { externalLinks } : {}),
    ...(hiddenMissionIds != null ? { hiddenMissionIds } : {}),
    ...(specialHours != null ? { specialHours } : {}),
  };
}

function addressesMatch(left, right) {
  return ['line1', 'line2', 'city', 'state', 'zip', 'country']
    .every((field) => cleanString(left?.[field]) === cleanString(right?.[field]));
}

function applyLocationDetailsOverrides(locations, docs) {
  if (!Array.isArray(docs) || docs.length === 0) return { locations, appliedCount: 0 };

  const knownSlugs = new Set(locations.map((loc) => loc.slug).filter(Boolean));
  const patches = new Map();
  for (const doc of docs) {
    const slug = cleanString(doc?.locationSlug);
    if (!knownSlugs.has(slug)) continue;

    const patch = patchForDoc(doc);
    if (patch) patches.set(slug, patch);
  }

  if (patches.size === 0) return { locations, appliedCount: 0 };

  return {
    appliedCount: patches.size,
    locations: locations.map((loc) => {
      const patch = patches.get(loc.slug);
      if (!patch) return loc;
      const externalLinks = patch.externalLinks || {};
      const hasLink = (field) => Object.prototype.hasOwnProperty.call(externalLinks, field);
      const addressChanged = Boolean(patch.address && !addressesMatch(loc.address, patch.address));
      const applyHiddenMissionIds = Boolean(
        patch.hiddenMissionIds &&
        (patch.hiddenMissionIds.length > 0 || Array.isArray(loc.hiddenMissionIds)),
      );

      return {
        ...loc,
        ...(patch.address ? { address: { ...loc.address, ...patch.address } } : {}),
        ...(patch.hours ? { hours: { ...(loc.hours || {}), ...patch.hours } } : {}),
        ...(addressChanged && patch.mapUrl ? { mapUrl: patch.mapUrl } : {}),
        ...(hasLink('externalUrl') ? { externalUrl: externalLinks.externalUrl } : {}),
        ...(hasLink('bookingUrl') ? { bookingUrl: externalLinks.bookingUrl } : {}),
        ...(hasLink('rollerCheckoutUrl')
          ? { rollerCheckoutUrl: externalLinks.rollerCheckoutUrl }
          : hasLink('bookingUrl') && loc.bookingProvider === 'roller'
            ? { rollerCheckoutUrl: externalLinks.bookingUrl }
            : {}),
        ...(hasLink('giftCardUrl') ? { giftCardUrl: externalLinks.giftCardUrl } : {}),
        ...(hasLink('waiverUrl') ? { waiverUrl: externalLinks.waiverUrl } : {}),
        ...(externalLinks.groupFormUrls
          ? { groupFormUrls: { ...(loc.groupFormUrls || {}), ...externalLinks.groupFormUrls } }
          : {}),
        ...(applyHiddenMissionIds ? { hiddenMissionIds: patch.hiddenMissionIds } : {}),
        ...(patch.specialHours ? { specialHours: patch.specialHours } : {}),
      };
    }),
  };
}

async function fetchLocationDetails(origin) {
  return fetchCmsDocs(origin, locationDetailsUrl, 'location details');
}

// Local facts: null when the CMS could not be read (the build then uses the
// repo facts), otherwise the approved records.
async function fetchLocalFacts(origin) {
  // A CMS released before local facts existed answers 404: use the repo facts.
  const docs = await fetchCmsDocs(origin, localFactsUrl, 'local facts', { missingIsNull: true, notFoundIsMissing: true });
  return docs == null ? null : docs.map(normalizeLocalFacts).filter(Boolean);
}

function siteSettingsUrl(origin) {
  const url = new URL('/api/globals/site-settings', `${origin}/`);
  url.searchParams.set('depth', '0');
  return url;
}

/**
 * The CMS "Show local facts on the website" switch. Off when it is off, when the
 * CMS predates the switch (404), or when the CMS can't be read in a non-strict
 * build. Strict builds still fail on a CMS that can't be reached.
 */
export async function fetchLocalFactsShown(origin) {
  const strict = cmsBuildStrict();
  const base = validatedCmsOriginBase(cleanString(origin).replace(/\/+$/, ''));
  if (!base) {
    if (strict) {
      throw new Error('PAYLOAD_CMS_BUILD_STRICT is set but PAYLOAD_CMS_ORIGIN is missing, invalid, or not allowed.');
    }
    return false;
  }
  const url = siteSettingsUrl(base);
  try {
    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(PAYLOAD_FETCH_TIMEOUT_MS),
    });
    if (res.status === 404) return false;
    if (!res.ok) {
      if (strict) throw new Error(`GET ${url} failed: ${res.status}`);
      console.warn(`[locations] could not read the local facts switch (GET ${url} returned ${res.status}); hiding local facts.`);
      return false;
    }
    const body = await res.json();
    return body?.showLocalFacts === true;
  } catch (err) {
    if (strict) throw err;
    console.warn('[locations] could not read the local facts switch; hiding local facts:', err instanceof Error ? err.message : err);
    return false;
  }
}

async function fetchCmsDocs(origin, urlFor, label, { missingIsNull = false, notFoundIsMissing = false } = {}) {
  const none = missingIsNull ? null : [];
  const strict = cmsBuildStrict();
  const raw = cleanString(origin).replace(/\/+$/, '');
  const base = validatedCmsOriginBase(raw);
  if (!base) {
    if (strict) {
      throw new Error('PAYLOAD_CMS_BUILD_STRICT is set but PAYLOAD_CMS_ORIGIN is missing, invalid, or not allowed.');
    }
    if (raw) console.warn(`[locations] skipping optional CMS ${label}: invalid or disallowed PAYLOAD_CMS_ORIGIN`);
    return none;
  }

  const url = urlFor(base);
  try {
    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(PAYLOAD_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      if (res.status === 404 && notFoundIsMissing) {
        console.warn(`[locations] the CMS has no ${label} yet (GET ${url} returned 404); using the code-owned fallback.`);
        return none;
      }
      if (strict) throw new Error(`GET ${url} failed: ${res.status}`);
      console.warn(`[locations] optional CMS ${label} skipped: GET ${url} failed: ${res.status}`);
      return none;
    }

    const body = await res.json();
    return Array.isArray(body?.docs) ? body.docs : none;
  } catch (err) {
    if (strict) throw err;
    console.warn(
      `[locations] optional CMS ${label} fetch failed:`,
      err instanceof Error ? err.message : err,
    );
    return none;
  }
}

export async function generatePublicLocations({ origin = cmsOriginFromEnv(), outputPath = publicLocationsPath } = {}) {
  const baseDocument = readLocationsDocument();
  const baseLocations = Array.isArray(baseDocument.locations) ? baseDocument.locations : [];
  const docs = await fetchLocationDetails(origin);
  const showFacts = await fetchLocalFactsShown(origin);
  const overridden = applyLocationDetailsOverrides(baseLocations, docs);
  const appliedCount = overridden.appliedCount;
  let locations = overridden.locations;
  if (showFacts) {
    const factEntries = await fetchLocalFacts(origin);
    locations = applyLocalFacts(locations, factEntries ?? [], pageTranslationsByLocale());
    console.log(
      factEntries
        ? `[locations] local facts: shown; ${factEntries.length} approved CMS record(s).`
        : '[locations] local facts: shown; from data/locations.json.',
    );
  } else {
    // Hidden: the location records stay exactly as they were before local facts.
    console.log('[locations] local facts: hidden (Site settings > Show local facts is off).');
  }
  const profile = resolveSiteProfile(process.env);
  const resolvedDocument = {
    ...baseDocument,
    siteProfile: profile.id,
    locations: publicLocationsForProfile(locations, profile),
  };

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(resolvedDocument, null, 2)}\n`);
  await generateLocalGroupPages({ origin, locations });

  console.log(
    appliedCount > 0
      ? `[locations] wrote public data with ${appliedCount} CMS location detail override(s).`
      : '[locations] wrote public data from code-owned location fallback.',
  );

  return { appliedCount, outputPath };
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  generatePublicLocations().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
