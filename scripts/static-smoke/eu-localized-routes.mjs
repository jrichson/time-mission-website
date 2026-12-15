// Moved from tests/smoke/eu-profile.spec.js, which loaded every EU route in four languages
// in a browser (up to 20 minutes on CI) to read what the build already wrote.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveSiteProfile } from '../../config/site-profiles.mjs';
import { buildLocationRouteManifest } from '../lib/location-route-manifest.mjs';
import { DIST, page, text } from './dom.mjs';

function localizedHtmlRoutes(locale) {
  const base = path.join(DIST, locale);
  const files = [];
  const routes = fs.existsSync(path.join(DIST, `${locale}.html`)) ? ['/'] : [];
  const visit = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(absolute);
      else if (entry.name.endsWith('.html')) files.push(path.relative(base, absolute));
    }
  };
  visit(base);
  routes.push(...files.map(
    (file) => `/${file.replace(/(?:^|\/)index\.html$/, '').replace(/\.html$/, '')}`.replace(/\/$/, '') || '/',
  ));
  return routes.sort();
}

export const checks = [
  {
    name: 'every localized EU route renders in each enabled language',
    profile: 'eu',
    run() {
      const expectedRoutes = localizedHtmlRoutes('nl');
      // Venue-prefixed copies of shared pages (e.g. /nl/eindhoven/faq) are rendered too.
      const venuePaths = buildLocationRouteManifest(resolveSiteProfile({ TM_SITE_PROFILE: 'eu' })).LOCATION_ROUTE_ENTRIES.filter((entry) => !entry.externalUrl).map((entry) => entry.canonicalPath);
      const isVenueCopy = (route) => venuePaths.some((venue) => (
        route.startsWith(`${venue}/`) && expectedRoutes.includes(route.slice(venue.length))
      ));
      const sharedRoutes = expectedRoutes.filter((route) => !isVenueCopy(route));
      assert.equal(sharedRoutes.length, 45, 'shared EU routes');
      assert.ok(sharedRoutes.includes('/leaderboard'), 'shared EU routes include /leaderboard');
      assert.ok(expectedRoutes.length > sharedRoutes.length, 'venue copies of shared pages are built');

      const problems = [];
      for (const locale of ['nl', 'fr', 'es']) {
        assert.deepEqual(localizedHtmlRoutes(locale), expectedRoutes, `${locale} has the same routes as nl`);
        for (const route of expectedRoutes) {
          const localizedPath = `/${locale}${route === '/' ? '' : route}`;
          const built = page(localizedPath);
          if (!new RegExp(`^${locale}(?:-|$)`, 'i').test(built.lang() || '')) {
            problems.push(`${localizedPath}: <html lang="${built.lang()}">`);
          }
          const main = built.$('main');
          if (!main || !text(main)) problems.push(`${localizedPath}: <main> is missing or empty`);
        }
      }
      assert.deepEqual(problems, []);
    },
  },
];
