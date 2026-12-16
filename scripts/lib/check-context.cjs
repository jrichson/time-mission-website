'use strict';

/**
 * Shared data for the check scripts: the repo paths, the site profile, the route registry
 * and the location roster, loaded once per process. Checks read these from here instead of
 * each opening routes.json and data/locations.json on its own.
 */
const fs = require('node:fs');
const path = require('node:path');
const {
  isInternalLocation,
  resolveSiteProfile,
  routeServesProfile,
} = require('../../config/site-profiles.mjs');

const root = path.resolve(__dirname, '..', '..');
const distDir = path.join(root, 'dist');

const textCache = new Map();
const jsonCache = new Map();

/** Reads a repo file (path relative to the repo root) as UTF-8 text. */
function readText(rel) {
  if (!textCache.has(rel)) textCache.set(rel, fs.readFileSync(path.join(root, rel), 'utf8'));
  return textCache.get(rel);
}

/** Parses a repo JSON file. The parsed value is shared: do not change it. */
function readJson(rel) {
  if (!jsonCache.has(rel)) jsonCache.set(rel, JSON.parse(readText(rel)));
  return jsonCache.get(rel);
}

function locationsOf(document) {
  if (Array.isArray(document)) return document;
  return Array.isArray(document?.locations) ? document.locations : [];
}

/** Every location in data/locations.json, for every site profile. */
function locations() {
  return locationsOf(readJson('data/locations.json'));
}

/**
 * The location roster the build published (public/data/locations.json, which a build writes
 * with CMS data merged in), or data/locations.json when no build has run.
 */
function builtLocations() {
  const rel = fs.existsSync(path.join(root, 'public/data/locations.json'))
    ? 'public/data/locations.json'
    : 'data/locations.json';
  return locationsOf(readJson(rel));
}

/** The route registry (routes.json with derived fields filled in). */
function routeRegistry() {
  return require('../../src/lib/route-registry.mjs').routeRegistry;
}

function routes() {
  return routeRegistry().routes || [];
}

let siteProfile;
/** The site profile from TM_SITE_PROFILE (us when unset). */
function profile() {
  if (!siteProfile) siteProfile = resolveSiteProfile(process.env);
  return siteProfile;
}

/** The location a canonical path belongs to (`/houston` and `/houston/...`), if any. */
function locationForPath(canonicalPath, list = locations()) {
  return list.find(({ slug, id }) => {
    const locationPath = `/${slug || id}`;
    return canonicalPath === locationPath || canonicalPath.startsWith(`${locationPath}/`);
  });
}

/**
 * Whether the current profile's build has a page for this route: the route serves the profile,
 * and if it belongs to a location, that location is in the profile's region.
 */
function routeBuiltForProfile(route, list = locations()) {
  const location = locationForPath(route.canonicalPath, list);
  if (location && !isInternalLocation(location, profile())) return false;
  return routeServesProfile(route, profile());
}

/**
 * The robots value seo-robots.json gives a canonical path: the first matching rule wins.
 * Keep in sync with src/lib/seo/route-patterns.ts.
 */
function robotsForPath(canonicalPath) {
  for (const rule of readJson('src/data/site/seo-robots.json').rules) {
    if (rule.match === 'exact' && rule.path === canonicalPath) return rule.robots;
    if (rule.match === 'prefix' && rule.path && canonicalPath.startsWith(rule.path)) return rule.robots;
    if (rule.match === 'default') return rule.robots;
  }
  return 'index,follow';
}

/** Stops the check when dist/ is missing, with the usual message. */
function requireDist(title) {
  if (fs.existsSync(distDir)) return;
  console.error(`${title} failed:`);
  console.error('- dist/ missing — run npm run build:astro first');
  process.exit(1);
}

module.exports = {
  root,
  distDir,
  readText,
  readJson,
  locations,
  builtLocations,
  routeRegistry,
  routes,
  profile,
  locationForPath,
  routeBuiltForProfile,
  robotsForPath,
  requireDist,
};
