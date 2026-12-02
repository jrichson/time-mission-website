#!/usr/bin/env node
// Lists approved local facts that still need a Spanish, Dutch or French
// translation before release, and exits 1 when there are any.
//
//   node scripts/check-local-fact-translations.mjs [--cms=<origin>] [--json]
//
// Translations come from the CMS (typed by a person) or from
// src/data/site/local-facts-translations.json (filled in before release).
import { factLanguagesFor, normalizeLocalFacts } from '../cms/lib/local-facts.js';
import { missingFactTranslations } from './lib/local-facts.mjs';

const DEFAULT_CMS = 'https://time-mission-website-production.up.railway.app';

/** Approved local facts from the CMS, or null when the CMS has none (404). */
export async function fetchApprovedLocalFacts(origin = DEFAULT_CMS) {
  const url = new URL('/api/local-facts', `${origin.replace(/\/+$/, '')}/`);
  url.searchParams.set('limit', '250');
  url.searchParams.set('depth', '0');
  url.searchParams.set('where[published][equals]', 'true');
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`the CMS answered ${response.status}`);
  const body = await response.json();
  return (body?.docs || []).map(normalizeLocalFacts).filter(Boolean);
}

/** The CMS "Show local facts on the website" switch; a CMS without it (404) means off. */
export async function localFactsShown(origin = DEFAULT_CMS) {
  const url = new URL('/api/globals/site-settings', `${origin.replace(/\/+$/, '')}/`);
  url.searchParams.set('depth', '0');
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (response.status === 404) return false;
  if (!response.ok) throw new Error(`the CMS answered ${response.status} for site settings`);
  return (await response.json())?.showLocalFacts === true;
}

export async function untranslatedLocalFacts(origin = DEFAULT_CMS) {
  const entries = await fetchApprovedLocalFacts(origin);
  return entries ? missingFactTranslations(entries, factLanguagesFor) : [];
}

/** Missing translations, and whether they would block a release (only when facts are shown). */
export async function localFactTranslationStatus(origin = DEFAULT_CMS) {
  const [shown, missing] = await Promise.all([localFactsShown(origin), untranslatedLocalFacts(origin)]);
  return { missing, shown };
}

export function describeMissing(missing) {
  return missing.map((item) => `  - ${item.slug} ${item.field} (${item.locale}): ${item.english}`).join('\n');
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const cmsArg = process.argv.find((arg) => arg.startsWith('--cms='));
  const origin = cmsArg ? cmsArg.slice('--cms='.length) : DEFAULT_CMS;
  try {
    const { missing, shown } = await localFactTranslationStatus(origin);
    if (process.argv.includes('--json')) {
      console.log(JSON.stringify({ missing, shown }, null, 2));
    } else if (missing.length) {
      console.log(
        shown
          ? `${missing.length} local fact translation(s) missing:\n${describeMissing(missing)}`
          : `Local facts are hidden; ${missing.length} translation(s) will be needed before turning them on:\n${describeMissing(missing)}`,
      );
      console.log('\nAdd them to src/data/site/local-facts-translations.json (keyed by the English text).');
    } else {
      console.log(`Every approved local fact is translated${shown ? '' : ' (local facts are hidden on the website)'}.`);
    }
    process.exit(missing.length && shown ? 1 : 0);
  } catch (error) {
    console.error(`Could not check local fact translations: ${error.message}`);
    process.exit(2);
  }
}
