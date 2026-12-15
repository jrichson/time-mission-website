#!/usr/bin/env node
/**
 * Registers the location offer pages defined in src/lib/location-promos.mjs:
 *   /<slug>/bonus-offer  ($15 Bonus offer)
 *   /<slug>/promos       (official offers hub)
 *   /<slug>/signup       (opening-news sign-up for coming-soon locations)
 * Writes route rows, SEO title/description, .html redirects and Spanish page copy.
 *
 * Usage:
 *   node scripts/sync-location-promos.mjs          write changes
 *   node scripts/sync-location-promos.mjs --check  exit 1 if anything is out of date
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { minimizeRoute } from '../src/lib/route-registry.mjs';

import { seoLandingPhoto } from '../src/lib/seo-landing/photos.mjs';
import {
    BONUS_OFFER,
    COMING_SOON_SIGNUP,
    comingSoonSignupCopy,
    PROMO_HUB_LOCATIONS,
    PROMO_HUB_SLUG,
    bonusOfferCopy,
    cityOf,
    collectPairs,
    promoHubCopy,
    promoHubOffers,
} from '../src/lib/location-promos.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const checkOnly = process.argv.includes('--check');
const changes = [];
const paths = {
    locations: path.join(root, 'data', 'locations.json'),
    routes: path.join(root, 'src', 'data', 'routes.json'),
    seoRoutes: path.join(root, 'src', 'data', 'site', 'seo-routes.json'),
    pageI18n: path.join(root, 'src', 'data', 'site', 'page-i18n.json'),
    redirects: path.join(root, '_redirects'),
};

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const jsonText = (value) => `${JSON.stringify(value, null, 2)}\n`;
function writeIfChanged(file, next, label) {
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (current === next) return;
    changes.push(label);
    if (!checkOnly) fs.writeFileSync(file, next, 'utf8');
}

const locations = readJson(paths.locations).locations;
const bySlug = (slug) => {
    const location = locations.find((loc) => loc.slug === slug);
    if (!location) throw new Error(`Unknown location ${slug}`);
    return location;
};

// Every page with its SEO and all { en, es } copy it can render (all offers, any date).
const pages = [];
for (const slug of BONUS_OFFER.locations) {
    const location = bySlug(slug);
    const copy = bonusOfferCopy(location);
    pages.push({
        id: `${slug}-bonus-offer`,
        canonicalPath: `/${slug}/${BONUS_OFFER.slug}`,
        seo: copy.seo,
        pairs: [
            ...collectPairs(copy),
            seoLandingPhoto(copy.detail.photo).alt,
            ...(BONUS_OFFER.heroArt ? [BONUS_OFFER.heroArt.alt] : []),
            { en: cityOf(location), es: cityOf(location) },
        ],
    });
}
for (const slug of PROMO_HUB_LOCATIONS) {
    const location = bySlug(slug);
    const copy = promoHubCopy(location);
    pages.push({
        id: `${slug}-promos`,
        canonicalPath: `/${slug}/${PROMO_HUB_SLUG}`,
        seo: copy.seo,
        pairs: [
            ...collectPairs(copy),
            ...collectPairs(promoHubOffers(location, '0000-00-00')),
            { en: cityOf(location), es: cityOf(location) },
        ],
    });
}

for (const slug of COMING_SOON_SIGNUP.locations) {
    const location = bySlug(slug);
    const copy = comingSoonSignupCopy(location);
    pages.push({
        id: `${slug}-signup`,
        canonicalPath: `/${slug}/${COMING_SOON_SIGNUP.slug}`,
        seo: copy.seo,
        pairs: [...collectPairs(copy), { en: cityOf(location), es: cityOf(location) }],
    });
}

// routes.json
const registry = readJson(paths.routes);
for (const page of pages) {
    const row = {
        id: page.id,
        canonicalPath: page.canonicalPath,
        redirectSources: [`${page.canonicalPath}.html`],
        outputFile: `${page.canonicalPath.slice(1)}.html`,
        sitemap: true,
        status: 301,
        siteProfiles: ['us'],
    };
    const index = registry.routes.findIndex((route) => route.canonicalPath === page.canonicalPath);
    // Stored minimal (src/lib/route-registry.mjs): values the path implies are dropped.
    if (index === -1) registry.routes.push(minimizeRoute(row));
    else registry.routes[index] = minimizeRoute({ ...registry.routes[index], ...row });
}
writeIfChanged(paths.routes, jsonText(registry), 'update src/data/routes.json');

// seo-routes.json
const seoRoutes = readJson(paths.seoRoutes);
for (const page of pages) {
    seoRoutes[page.canonicalPath] = {
        title: page.seo.title.en,
        description: page.seo.description.en,
        ogImage: '/assets/photos/TM-Groups-1200.webp',
        twitterImage: '/assets/photos/TM-Groups-1200.webp',
    };
}
writeIfChanged(paths.seoRoutes, jsonText(seoRoutes), 'update src/data/site/seo-routes.json');

// CMS site-page seed snapshot (read by cms/migrations/20261210_090000_location_offer_pages.ts)
const cmsRows = pages.map((page) => [
    '  {',
    `    'path': '${page.canonicalPath}',`,
    `    'title': ${JSON.stringify(page.seo.title.en)},`,
    `    'metaTitle': ${JSON.stringify(page.seo.title.en)},`,
    `    'metaDescription': ${JSON.stringify(page.seo.description.en)},`,
    "    'robots': 'index,follow',",
    "    'ogImage': '/assets/photos/TM-Groups-1200.webp',",
    "    'twitterImage': '/assets/photos/TM-Groups-1200.webp'",
    '  }',
].join('\n'));
writeIfChanged(
    path.join(root, 'cms', 'migration-data', '20261210_location_offer_pages_snapshot.ts'),
    `// Generated by scripts/sync-location-promos.mjs. Do not edit by hand.\nexport const LOCATION_OFFER_PAGES_SNAPSHOT = [\n${cmsRows.join(',\n')}\n];\n`,
    'update cms/migration-data/20261210_location_offer_pages_snapshot.ts',
);

// _redirects
const redirectsText = fs.readFileSync(paths.redirects, 'utf8');
const existing = new Set(redirectsText.split('\n').map((line) => line.trim().split(/\s+/).slice(0, 2).join(' ')));
const missing = pages.map((page) => `${page.canonicalPath}.html ${page.canonicalPath}`).filter((row) => !existing.has(row));
if (missing.length) {
    const header = redirectsText.includes('# Location offer pages') ? '' : '\n# Location offer pages\n';
    const separator = redirectsText.endsWith('\n') ? '' : '\n';
    writeIfChanged(paths.redirects, `${redirectsText}${separator}${header}${missing.map((row) => `${row} 301`).join('\n')}\n`, 'update _redirects');
}

// page-i18n.json: Spanish copy per route. Strings that stay the same (names) are preserved terms.
const pageI18n = readJson(paths.pageI18n);
pageI18n.routes ??= {};
const usProfile = (((pageI18n._profiles ??= {}).us ??= {}));
usProfile.preservedSourceTerms ??= {};
usProfile.preservedSourceTerms.es ??= [];
const preserved = new Set(usProfile.preservedSourceTerms.es);
const normalize = (value) => String(value).replace(/\s+/g, ' ').trim();
for (const page of pages) {
    const es = {};
    for (const pair of [...page.pairs, page.seo.title, page.seo.description]) {
        const en = normalize(pair.en);
        if (!/[A-Za-z]/.test(en)) continue;
        es[en] = normalize(pair.es);
        if (en === es[en]) preserved.add(en);
    }
    pageI18n.routes[page.canonicalPath] = {
        ...(pageI18n.routes[page.canonicalPath] || {}),
        es: Object.fromEntries(Object.entries(es).sort(([a], [b]) => a.localeCompare(b))),
    };
}
// Labels the main location pages show for these sub-pages (see LOCAL_SUBPAGE_LABELS).
usProfile.translations ??= {};
usProfile.translations.es ??= {};
for (const [en, es] of [['$15 Bonus Offer', 'Oferta de $15 de bono'], ['Offers', 'Ofertas']]) {
    const current = usProfile.translations.es[en] ?? pageI18n.translations?.es?.[en];
    if (current === undefined) usProfile.translations.es[en] = es;
    else if (current !== es) throw new Error(`"${en}" is already translated as "${current}"`);
}
usProfile.preservedSourceTerms.es = [
    ...usProfile.preservedSourceTerms.es,
    ...[...preserved].filter((term) => !usProfile.preservedSourceTerms.es.includes(term)).sort(),
];
writeIfChanged(paths.pageI18n, jsonText(pageI18n), 'update src/data/site/page-i18n.json');

if (checkOnly && changes.length) {
    console.error('Location offer pages are out of sync. Run: node scripts/sync-location-promos.mjs');
    for (const change of changes) console.error(`- ${change}`);
    process.exit(1);
}
console.log(changes.length ? `Location offer pages: ${changes.join('; ')}` : `Location offer pages: ${pages.length} pages in sync`);
