#!/usr/bin/env node
// Sets up a location's opening offer: a "<percent>% off tickets" page at
// /<slug>/grand-opening with a promo code, plus (by default) a ticker that links to it.
//
//   npm run new:opening-offer -- --location dallas --code OPEN50 \
//     --booking-url "https://ecom.roller.app/.../products?code=OPEN50" \
//     [--percent 50] [--image ~/Downloads/offer.jpg] [--no-ticker] [--dry-run]
//
// It writes the page, route, SEO entry, .html redirect, Spanish copy, page images,
// ticker text in four languages, and a CMS migration that seeds the site page and
// points the location's ticker at the offer. Copy lives in src/lib/opening-offer-copy.mjs.
// Then: npx vitest run, npm run build:us, open a PR, release with the CMS step.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { minimizeRoute, routeIdFor } from '../src/lib/route-registry.mjs';

import {
  openingOfferCopy,
  openingOfferImagePath,
  openingOfferImageWidths,
  openingOfferSpanish,
  openingOfferTicker,
} from '../src/lib/opening-offer-copy.mjs';

const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CMS_BANNERS_URL = 'https://time-mission-website-production.up.railway.app/api/announcement-banners?depth=0&limit=200';

const readJson = (root, rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const tsString = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

export function parseArgs(argv) {
  const opts = { percent: 50, ticker: true, dryRun: false, image: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => argv[++i] ?? '';
    if (arg === '--location') opts.slug = next();
    else if (arg === '--code') opts.code = next();
    else if (arg === '--booking-url') opts.bookingUrl = next();
    else if (arg === '--percent') opts.percent = Number(next());
    else if (arg === '--image') opts.image = next();
    else if (arg === '--no-ticker') opts.ticker = false;
    else if (arg === '--dry-run') opts.dryRun = true;
    else throw new Error(`Unknown option ${arg}`);
  }
  return opts;
}

function validate(root, opts) {
  const errors = [];
  if (!opts.slug) errors.push('--location is required (a location slug, e.g. dallas).');
  if (!opts.code || !/^[A-Z0-9]+$/i.test(opts.code)) errors.push('--code is required (letters and digits, e.g. OPEN50).');
  if (!/^https:\/\/\S+$/.test(opts.bookingUrl || '')) errors.push('--booking-url must be an https link.');
  if (!Number.isInteger(opts.percent) || opts.percent < 1 || opts.percent > 100) errors.push('--percent must be a whole number from 1 to 100.');
  if (opts.image && !fs.existsSync(opts.image)) errors.push(`--image ${opts.image} does not exist.`);
  const locations = readJson(root, 'data/locations.json');
  const list = Array.isArray(locations) ? locations : locations.locations;
  const location = list.find((loc) => loc.slug === opts.slug);
  if (opts.slug && !location) errors.push(`No location with slug "${opts.slug}" in data/locations.json.`);
  if (location && location.region !== 'us') errors.push('Opening offer pages are set up for US locations only (Spanish copy, US ticker).');
  if (opts.slug && fs.existsSync(path.join(root, `src/pages/${opts.slug}/grand-opening.astro`))) {
    errors.push(`src/pages/${opts.slug}/grand-opening.astro already exists. Edit it instead.`);
  }
  if (errors.length) throw new Error(errors.join('\n'));
  return location;
}

function nextMigrationStamp(root, today) {
  const names = fs.readdirSync(path.join(root, 'cms/migrations')).filter((name) => /^\d{8}_\d{6}_/.test(name)).sort();
  const last = names.at(-1)?.slice(0, 8) || '';
  let day = today.replace(/-/g, '');
  if (day <= last) {
    const date = new Date(`${last.slice(0, 4)}-${last.slice(4, 6)}-${last.slice(6, 8)}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + 1);
    day = date.toISOString().slice(0, 10).replace(/-/g, '');
  }
  return day;
}

/** Every file change, computed without touching disk. `previousTicker` is the live CMS banner text ('' for none). */
export function planOpeningOffer(root, opts, { previousTicker = '', today = new Date().toISOString().slice(0, 10) } = {}) {
  const location = validate(root, opts);
  const { slug, code, bookingUrl, percent } = opts;
  const city = location.shortName;
  const hasImage = Boolean(opts.image);
  const copy = openingOfferCopy({ city, percent, code });
  const canonicalPath = `/${slug}/grand-opening`;
  const ogImage = hasImage ? openingOfferImagePath(slug, 1200) : '/assets/photos/TM-Groups-1200.webp';
  const files = new Map();
  const notes = [];

  // Page
  files.set(`src/pages/${slug}/grand-opening.astro`, `---
import OpeningOfferPage from '../../components/OpeningOfferPage.astro';
---

<OpeningOfferPage
    locationSlug="${slug}"
    promoCode="${code}"
    bookingUrl="${bookingUrl}"${percent !== 50 ? `\n    percentOff={${percent}}` : ''}${hasImage ? '\n    hasImage' : ''}
/>
`);

  // Route, after the location's other routes
  const routes = readJson(root, 'src/data/routes.json');
  const list = routes.routes;
  const idAt = (index) => (list[index] ? list[index].id ?? routeIdFor(list[index].canonicalPath) : undefined);
  let at = list.findIndex((_, index) => idAt(index) === slug);
  if (at === -1) throw new Error(`No route with id "${slug}" in src/data/routes.json.`);
  while (idAt(at + 1)?.startsWith(`${slug}-`)) at += 1;
  // Stored minimal: id, outputFile, redirectSources, sitemap and status all follow from the path.
  list.splice(at + 1, 0, minimizeRoute({ canonicalPath }));
  files.set('src/data/routes.json', json(routes));

  const outputs = readJson(root, 'src/data/site/astro-rendered-output-files.json');
  outputs.outputFiles = [...new Set([...outputs.outputFiles, `${slug}/grand-opening.html`])].sort();
  files.set('src/data/site/astro-rendered-output-files.json', json(outputs));

  const seo = readJson(root, 'src/data/site/seo-routes.json');
  seo[canonicalPath] = { title: copy.seoTitle, description: copy.seoDescription, ogImage, twitterImage: ogImage };
  files.set('src/data/site/seo-routes.json', json(seo));

  const redirects = fs.readFileSync(path.join(root, '_redirects'), 'utf8');
  const anchor = `/${slug}.html /${slug} 301\n`;
  const line = `${canonicalPath}.html ${canonicalPath} 301\n`;
  if (!redirects.includes(line)) {
    files.set('_redirects', redirects.includes(anchor) ? redirects.replace(anchor, anchor + line) : redirects + line);
  }

  // Spanish copy, and keep the code untranslated
  const pageI18n = readJson(root, 'src/data/site/page-i18n.json');
  Object.assign(pageI18n._profiles.us.translations.es, openingOfferSpanish({ city, percent, code }));
  const preserved = pageI18n._policy.preservedSourceTerms.common;
  if (!preserved.includes(code)) preserved.push(code);
  files.set('src/data/site/page-i18n.json', json(pageI18n));

  // Ticker
  if (opts.ticker) {
    const tickers = openingOfferTicker({ percent });
    const key = `ticker.location.${slug}`;
    const i18n = readJson(root, 'src/data/site/i18n.json');
    for (const [lang, text] of Object.entries(tickers)) {
      if (i18n.translations[lang]) i18n.translations[lang][key] = text;
    }
    files.set('src/data/site/i18n.json', json(i18n));

    // locations.json has hand-formatted sections, so change only this location's ticker line.
    const locationsText = fs.readFileSync(path.join(root, 'data/locations.json'), 'utf8');
    const slugAt = locationsText.search(new RegExp(`"slug":\\s*"${slug}"`));
    const tickerMatch = /"ticker":\s*"(?:[^"\\]|\\.)*"/.exec(locationsText.slice(slugAt));
    const nextSlugAt = locationsText.slice(slugAt + 1).search(/"slug":\s*"/);
    if (slugAt === -1 || !tickerMatch || (nextSlugAt !== -1 && tickerMatch.index > nextSlugAt + 1)) {
      throw new Error(`Could not find the ${slug} ticker in data/locations.json.`);
    }
    const tickerAt = slugAt + tickerMatch.index;
    files.set('data/locations.json', locationsText.slice(0, tickerAt) + `"ticker": ${JSON.stringify(tickers.en)}`
      + locationsText.slice(tickerAt + tickerMatch[0].length));

    const contractPath = 'src/lib/payload/announcement-banner-contract.ts';
    const contract = fs.readFileSync(path.join(root, contractPath), 'utf8');
    const mapLine = `    [${tsString(tickers.en)}, '${key}'],\n`;
    if (!contract.includes(mapLine)) {
      const mapEnd = contract.indexOf(']);', contract.indexOf('ANNOUNCEMENT_MESSAGE_I18N_KEYS'));
      files.set(contractPath, contract.slice(0, mapEnd) + mapLine + contract.slice(mapEnd));
    }

    const layoutPath = 'src/layouts/SiteLayout.astro';
    const layout = fs.readFileSync(path.join(root, layoutPath), 'utf8');
    const setMatch = layout.match(/const usTickerLocationSlugs = new Set\(\[([^\]]*)\]\);/);
    if (!setMatch) throw new Error('Could not find usTickerLocationSlugs in SiteLayout.astro.');
    const slugs = setMatch[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean);
    if (!slugs.includes(slug)) {
      const updated = [...slugs, slug].map((s) => `'${s}'`).join(', ');
      files.set(layoutPath, layout.replace(setMatch[0], `const usTickerLocationSlugs = new Set([${updated}]);`));
    }
    if (!previousTicker) notes.push(`The CMS has no ticker for ${city}, so the migration adds none. Add one under Announcements, linked to ${canonicalPath}.`);
    const oldTicker = previousTicker || location.ticker || '';
    if (oldTicker) {
      const pinned = fs.readdirSync(path.join(root, 'tests'), { recursive: true })
        .filter((rel) => /\.(c?m?js|ts)$/.test(rel))
        .filter((rel) => fs.readFileSync(path.join(root, 'tests', rel), 'utf8').includes(`'${oldTicker}'`));
      for (const rel of pinned) notes.push(`tests/${rel} expects the old ticker "${oldTicker}". Update it to "${tickers.en}".`);
    }
  }

  // CMS migration: seed the site page; point the ticker at the offer
  const stamp = nextMigrationStamp(root, today);
  const id = slug.replace(/-/g, '_');
  const name = `${stamp}_090000_${id}_opening_offer`;
  const snapshotRel = `cms/migration-data/${stamp}_${id}_opening_offer_snapshot.ts`;
  const ticker = opts.ticker && previousTicker ? openingOfferTicker({ percent }).en : '';
  files.set(snapshotRel, `// Written by scripts/new-opening-offer.mjs.
export const OPENING_OFFER_PAGE_SNAPSHOT = [
  {
    path: ${tsString(canonicalPath)},
    title: ${tsString(copy.seoTitle)},
    metaTitle: ${tsString(copy.seoTitle)},
    metaDescription: ${tsString(copy.seoDescription)},
    robots: 'index,follow',
    ogImage: ${tsString(ogImage)},
    twitterImage: ${tsString(ogImage)},
  },
] as const;

// The ticker update, or null when there is no CMS ticker to change.
export const OPENING_OFFER_TICKER_SNAPSHOT = ${ticker ? `{
  slug: ${tsString(slug)},
  previousTicker: ${tsString(previousTicker)},
  ticker: ${tsString(ticker)},
  linkLabel: 'Learn more',
  linkUrl: ${tsString(canonicalPath)},
}` : 'null'} as const;
`);
  files.set(`cms/migrations/${name}.ts`, `// Written by scripts/new-opening-offer.mjs.
import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { OPENING_OFFER_PAGE_SNAPSHOT, OPENING_OFFER_TICKER_SNAPSHOT } from '../migration-data/${path.basename(snapshotRel, '.ts')}';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const page of OPENING_OFFER_PAGE_SNAPSHOT) {
    await db.execute(sql\`
      INSERT INTO "site_pages" (
        "title", "path", "published", "seo_meta_title", "seo_meta_description",
        "seo_robots", "seo_og_image", "seo_twitter_image"
      ) VALUES (
        \${page.title}, \${page.path}, true, \${page.metaTitle}, \${page.metaDescription},
        \${page.robots}::"enum_site_pages_seo_robots", \${page.ogImage}, \${page.twitterImage}
      ) ON CONFLICT ("path") DO NOTHING;
    \`);
  }

  const ticker = OPENING_OFFER_TICKER_SNAPSHOT as {
    slug: string; previousTicker: string; ticker: string; linkLabel: string; linkUrl: string;
  } | null;
  if (!ticker) return;
  // Only a ticker nobody has edited since the generator read it.
  await db.execute(sql\`
    UPDATE "announcement_banners"
    SET "message" = \${ticker.ticker}, "link_label" = \${ticker.linkLabel}, "link_url" = \${ticker.linkUrl}, "updated_at" = now()
    WHERE "message" = \${ticker.previousTicker}
      AND "id" IN (
        SELECT "_parent_id" FROM "announcement_banners_target_locations"
        WHERE "location_slug"::text = \${ticker.slug}
      );
  \`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  const ticker = OPENING_OFFER_TICKER_SNAPSHOT as {
    slug: string; previousTicker: string; ticker: string;
  } | null;
  if (!ticker) return;
  await db.execute(sql\`
    UPDATE "announcement_banners"
    SET "message" = \${ticker.previousTicker}, "link_label" = NULL, "link_url" = NULL, "updated_at" = now()
    WHERE "message" = \${ticker.ticker}
      AND "id" IN (
        SELECT "_parent_id" FROM "announcement_banners_target_locations"
        WHERE "location_slug"::text = \${ticker.slug}
      );
  \`);
}
`);

  const indexRel = 'cms/migrations/index.ts';
  let index = fs.readFileSync(path.join(root, indexRel), 'utf8');
  const importLine = `import * as migration_${name} from './${name}';\n`;
  const lastImport = index.lastIndexOf('\nimport * as migration_');
  const lastImportEnd = index.indexOf('\n', lastImport + 1) + 1;
  index = index.slice(0, lastImportEnd) + importLine + index.slice(lastImportEnd);
  const end = index.lastIndexOf('];');
  index = `${index.slice(0, end)}  {\n    up: migration_${name}.up,\n    down: migration_${name}.down,\n    name: '${name}'\n  },\n${index.slice(end)}`;
  files.set(indexRel, index);

  const images = hasImage
    ? openingOfferImageWidths.map((width) => ({ width, file: openingOfferImagePath(slug, width).slice(1) }))
    : [];
  if (!hasImage) notes.push('No --image given, so the page uses the standard group photo. Rerun with --image, or add the four webp sizes and hasImage later.');

  return { canonicalPath, files, images, notes, migration: name };
}

async function liveTicker(slug) {
  try {
    const res = await fetch(CMS_BANNERS_URL, { signal: AbortSignal.timeout(15_000) });
    const body = await res.json();
    const banner = (body.docs || []).find((doc) => (doc.targetLocations || []).some((target) => target.locationSlug === slug) && !doc.endsAt);
    return banner?.message || '';
  } catch (error) {
    throw new Error(`Could not read the live CMS tickers (${error.message}). Try again, or pass --no-ticker.`);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const previousTicker = opts.ticker && opts.slug ? await liveTicker(opts.slug) : '';
  const plan = planOpeningOffer(defaultRoot, opts, { previousTicker });

  console.log(`${opts.dryRun ? 'Would write' : 'Writing'} ${plan.canonicalPath}:`);
  for (const rel of plan.files.keys()) console.log(`  ${rel}`);
  for (const image of plan.images) console.log(`  ${image.file}`);
  if (opts.ticker && previousTicker) console.log(`Ticker: "${previousTicker}" becomes "${openingOfferTicker(opts).en}".`);
  for (const note of plan.notes) console.log(`Note: ${note}`);
  if (opts.dryRun) return;

  for (const image of plan.images) {
    const out = path.join(defaultRoot, image.file);
    const result = spawnSync('cwebp', ['-quiet', '-q', '80', '-resize', String(image.width), '0', opts.image, '-o', out], { encoding: 'utf8' });
    if (result.error || result.status !== 0) {
      throw new Error(`cwebp could not convert the image (${result.error?.message || result.stderr}). Install it with: brew install webp`);
    }
  }
  for (const [rel, content] of plan.files) {
    fs.mkdirSync(path.dirname(path.join(defaultRoot, rel)), { recursive: true });
    fs.writeFileSync(path.join(defaultRoot, rel), content);
  }
  console.log(`\nDone. Next: npx vitest run && npm run build:us, then open a PR. The release needs the CMS step (migration ${plan.migration}).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
