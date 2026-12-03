#!/usr/bin/env node
// Writes the translated page titles and descriptions for every venue's local group
// pages into src/data/site/page-i18n.json (routes./<venue>/groups...). The wording
// comes from src/data/site/local-group-pages-copy.json. Run after changing that
// file or adding a venue; `--check` fails when the catalog is out of date.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { groupPageHeadTranslations } from './lib/local-group-pages.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = path.join(root, 'src', 'data', 'site', 'page-i18n.json');
const locations = JSON.parse(fs.readFileSync(path.join(root, 'data', 'locations.json'), 'utf8')).locations || [];

export function withGroupPageHeads(catalog, venues = locations) {
  const generated = groupPageHeadTranslations(venues);
  const routes = { ...(catalog.routes || {}) };
  for (const key of Object.keys(routes)) {
    if (/^\/[a-z-]+\/groups(\/[a-z-]+)?$/.test(key) && !(key in generated)) delete routes[key];
  }
  for (const [route, locales] of Object.entries(generated)) {
    routes[route] = { ...(routes[route] || {}) };
    for (const [locale, strings] of Object.entries(locales)) {
      routes[route][locale] = { ...(routes[route][locale] || {}), ...strings };
    }
  }
  return { ...catalog, routes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const source = fs.readFileSync(catalogPath, 'utf8');
  const next = `${JSON.stringify(withGroupPageHeads(JSON.parse(source)), null, 2)}\n`;
  if (process.argv.includes('--check')) {
    if (next !== source) {
      console.error('page-i18n.json is missing local group page titles. Run: npm run generate:group-page-i18n');
      process.exit(1);
    }
    console.log('Local group page titles are translated for every venue.');
  } else {
    fs.writeFileSync(catalogPath, next, 'utf8');
    console.log('Wrote local group page titles to src/data/site/page-i18n.json.');
  }
}
