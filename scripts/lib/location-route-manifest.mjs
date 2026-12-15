/**
 * Venue paths and the shared pages copied under each venue path, for one site profile.
 * Built in memory from routes.json, locations.json and config/navigation-routes.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicLocationsForProfile, resolveSiteProfile, routeServesProfile } from '../../config/site-profiles.mjs';
import { routeRegistry } from '../../src/lib/route-registry.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));
}

function normalizePath(value) {
  const raw = String(value || '').trim();
  if (!raw || raw === '/') return '/';
  const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
  return withSlash.replace(/\/+$/, '') || '/';
}

export function buildLocationRouteManifest(profile = resolveSiteProfile(process.env)) {
  const registry = routeRegistry;
  const locations = publicLocationsForProfile(readJson('data/locations.json').locations || [], profile);
  const navigation = readJson('config/navigation-routes.json');

  const locationPaths = locations.map((loc) => normalizePath(`/${loc.slug || loc.id}`));
  const routes = (registry.routes || []).filter((route) => routeServesProfile(route, profile));
  const routePaths = new Set(routes.map((route) => normalizePath(route.canonicalPath)));
  const locationOwnsPath = (canonicalPath) =>
    locationPaths.some((locationPath) =>
      canonicalPath === locationPath || canonicalPath.startsWith(`${locationPath}/`),
    );

  return {
    LOCATION_ROUTE_LOCALES: profile.locales.filter((locale) => locale !== profile.defaultLocale),
    DYNAMIC_SHARED_PREFIXES: navigation.dynamicSharedPrefixes,
    LOCATION_ROUTE_ENTRIES: locations
      .map((loc) => ({
        canonicalPath: normalizePath(`/${loc.slug || loc.id}`),
        externalUrl: loc.pagePath ? '' : (loc.externalUrl || ''),
      }))
      .filter((entry) => routePaths.has(entry.canonicalPath)),
    PREFIXABLE_CANONICAL_PATHS: [...routePaths]
      .filter((canonicalPath) => canonicalPath !== '/' && !locationOwnsPath(canonicalPath)),
  };
}
