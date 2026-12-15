/**
 * Astro dist manifest — verifies Cloudflare-critical host files and representative
 * assets exist under dist/ after `npm run build:astro`.
 */
const fs = require('node:fs');
const path = require('node:path');
const { walkDeployFiles } = require('./lib/cloudflare-artifact-contract.cjs');
const {
  isInternalLocation,
  resolveSiteProfile,
  routeServesProfile,
} = require('../config/site-profiles.mjs');

const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');
const astroManifest = JSON.parse(fs.readFileSync(path.join(root, 'src/data/site/astro-rendered-output-files.json'), 'utf8'));
const astroRenderedHtml = new Set(astroManifest.outputFiles || []);
const routesDocument = JSON.parse(fs.readFileSync(path.join(root, 'src/data/routes.json'), 'utf8'));
const locationsDocument = JSON.parse(fs.readFileSync(path.join(root, 'data/locations.json'), 'utf8'));
const locations = Array.isArray(locationsDocument.locations) ? locationsDocument.locations : [];
const profile = resolveSiteProfile(process.env);
const { buildLocationRouteManifest } = require('./lib/location-route-manifest.mjs');
const routeManifest = buildLocationRouteManifest(profile);
const internalVenuePaths = routeManifest.LOCATION_ROUTE_ENTRIES
  .filter((entry) => !entry.externalUrl)
  .map((entry) => entry.canonicalPath.replace(/^\//, ''));
const externalRouteOutputs = new Set(
  (routesDocument.routes || [])
    .filter((route) => {
      const location = locations.find(({ slug, id }) => {
        const locationPath = `/${slug || id}`;
        return route.canonicalPath === locationPath
          || route.canonicalPath.startsWith(`${locationPath}/`);
      });
      return (location && !isInternalLocation(location, profile)) || !routeServesProfile(route, profile);
    })
    .map((route) => route.outputFile),
);

const errors = [];

if (!fs.existsSync(distDir) || !fs.statSync(distDir).isDirectory()) {
  console.error('Astro dist manifest check failed:');
  console.error('- dist/ directory missing (run npm run build:astro first)');
  process.exit(1);
}

function mustFile(rel) {
  const abs = path.join(distDir, rel);
  if (!fs.existsSync(abs)) errors.push(`Missing: ${rel}`);
}

function mustDirHasFiles(rel) {
  const abs = path.join(distDir, rel);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) {
    errors.push(`Missing or not a directory: ${rel}`);
    return;
  }
  const entries = fs.readdirSync(abs);
  if (!entries.length) errors.push(`Directory empty: ${rel}`);
}

function htmlFiles() {
  return walkDeployFiles(distDir, {
    baseDir: distDir,
    onPruned(rel) {
      errors.push(`Unexpected stale/generated artifact in dist: ${rel}`);
    },
    includeFile: (file) => file.endsWith('.html'),
  });
}

mustFile('_headers');
mustFile('_redirects');
mustFile('robots.txt');
mustFile('sitemap.xml');
mustFile('llms.txt');
mustFile('llms-full.txt');
mustFile('ai-context.md');
mustFile('pricing.md');
mustFile('404.html');
mustFile('data/locations.json');
mustFile('css/base.css');
mustDirHasFiles('css/bundles');
mustFile('js/locations.js');
mustFile('assets/logo/Time Mission Logo.svg');
mustFile('assets/logo/time-mission-logo-transparent.svg');
mustDirHasFiles('assets/fonts');

mustFile('about.html');
mustFile('index.html');
mustFile('faq.html');
mustFile('contact.html');
mustFile('privacy.html');
mustFile('missions.html');
mustFile('groups/corporate.html');
mustFile('groups/birthdays.html');
mustFile('groups/field-trips.html');
mustFile('groups/holidays.html');
mustFile('groups/private-events.html');
mustFile('groups/team-building.html');
mustFile('groups/youth-groups.html');
mustFile('groups/family-gatherings.html');
mustFile('groups/date-night.html');
mustFile('groups/bus-tours.html');
mustFile('groups/bachelor-ette.html');
mustFile('locations.html');
mustFile('contact-thank-you.html');
for (const rel of profile.id === 'eu'
  ? ['antwerp.html', 'brussels.html', 'eindhoven.html']
  : ['houston.html', 'philadelphia.html']) {
  mustFile(rel);
}

for (const rel of astroRenderedHtml) {
  if (externalRouteOutputs.has(rel)) continue;
  mustFile(rel);
}

function isRenderedPage(rel) {
  return astroRenderedHtml.has(rel) || rel.startsWith('c/') || rel.startsWith('blog/');
}

// Mirrors materializeLocationPages: shared pages copied under each internal venue path.
function isMaterializedLocationPage(rel) {
  const venue = internalVenuePaths.find((venuePath) => rel.startsWith(`${venuePath}/`));
  if (!venue) return false;
  const sharedRel = rel.slice(venue.length + 1);
  const sharedRoute = `/${sharedRel.replace(/\.html$/, '')}`;
  const prefixable = routeManifest.PREFIXABLE_CANONICAL_PATHS.includes(sharedRoute)
    || routeManifest.DYNAMIC_SHARED_PREFIXES.some((prefix) => sharedRoute.startsWith(`${prefix}/`));
  return prefixable && isRenderedPage(sharedRel);
}

for (const htmlFile of htmlFiles()) {
  const rel = path.relative(distDir, htmlFile).split(path.sep).join('/');
  const segments = rel.split('/');
  const localizedRoot = profile.localizedRoutes
    && profile.locales.some((locale) => (
      locale !== profile.defaultLocale && rel === `${locale}.html`
    ));
  const localizedNested = profile.localizedRoutes
    && profile.locales.includes(segments[0])
    && segments[0] !== profile.defaultLocale;
  let baseRel = rel;
  if (localizedRoot) baseRel = 'index.html';
  else if (localizedNested) baseRel = segments.slice(1).join('/');
  const expected = isRenderedPage(baseRel) || isMaterializedLocationPage(baseRel);
  if (!expected) {
    errors.push(`${rel}: unexpected HTML artifact in dist`);
  }
}

if (errors.length) {
  console.error('Astro dist manifest check failed:');
  for (const err of errors) console.error(`- ${err}`);
  process.exit(1);
}

console.log('Astro dist manifest check passed.');
