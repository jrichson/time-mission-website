/**
 * The one loader for src/data/routes.json.
 *
 * routes.json keeps each route in a minimal form: only `canonicalPath` plus the fields
 * that differ from what the path implies. `normalizeRoute` fills the rest, so every
 * consumer sees the full route object:
 *   id              canonicalPath without slashes, joined by "-" ("/" -> "home")
 *   outputFile      path + ".html" ("/" -> "index.html")
 *   redirectSources [path + ".html"] ("/" -> ["/index.html"]); written out when a route has more
 *   sitemap         true; written out only as `"sitemap": false`
 *   status          301
 * Scripts that add routes write rows with `minimizeRoute`, so the file stays minimal.
 *
 * Importable from Astro/TS, Node .mjs and CommonJS (`require('../src/lib/route-registry.mjs')`).
 */
import rawRegistry from '../data/routes.json' with { type: 'json' };

export const DEFAULT_ROUTE_STATUS = 301;
export const DEFAULT_ROUTE_SITEMAP = true;

/** Fields the loader derives; a raw row never stores them unless they differ from the default. */
export const DERIVED_ROUTE_FIELDS = ['id', 'outputFile', 'redirectSources', 'sitemap', 'status'];

/** Fields printed between canonicalPath and redirectSources, in the order routes always had. */
const LEADING_FIELDS = ['locationAlternate', 'locationCompatibilitySources', 'externalUrl'];

export function routeIdFor(canonicalPath) {
    return canonicalPath === '/' ? 'home' : canonicalPath.split('/').filter(Boolean).join('-');
}

export function routeOutputFileFor(canonicalPath) {
    return canonicalPath === '/' ? 'index.html' : `${canonicalPath.slice(1)}.html`;
}

export function defaultRedirectSources(canonicalPath) {
    return [canonicalPath === '/' ? '/index.html' : `${canonicalPath}.html`];
}

function sameList(a, b) {
    return Array.isArray(a) && a.length === b.length && a.every((value, index) => value === b[index]);
}

/** Full route object for one raw (minimal) routes.json row. */
export function normalizeRoute(raw) {
    const { canonicalPath } = raw;
    const route = {
        id: raw.id ?? routeIdFor(canonicalPath),
        canonicalPath,
    };
    for (const key of LEADING_FIELDS) {
        if (key in raw) route[key] = raw[key];
    }
    route.redirectSources = raw.redirectSources ?? defaultRedirectSources(canonicalPath);
    route.outputFile = raw.outputFile ?? routeOutputFileFor(canonicalPath);
    route.sitemap = raw.sitemap ?? DEFAULT_ROUTE_SITEMAP;
    route.status = raw.status ?? DEFAULT_ROUTE_STATUS;
    for (const [key, value] of Object.entries(raw)) {
        if (!(key in route)) route[key] = value;
    }
    return route;
}

/** Minimal routes.json row for a full (or partial) route object: drops every value the loader would fill. */
export function minimizeRoute(route) {
    const { canonicalPath } = route;
    const row = { canonicalPath };
    for (const [key, value] of Object.entries(route)) {
        if (key === 'canonicalPath') continue;
        if (key === 'id' && value === routeIdFor(canonicalPath)) continue;
        if (key === 'outputFile' && value === routeOutputFileFor(canonicalPath)) continue;
        if (key === 'redirectSources' && sameList(value, defaultRedirectSources(canonicalPath))) continue;
        if (key === 'sitemap' && value === DEFAULT_ROUTE_SITEMAP) continue;
        if (key === 'status' && value === DEFAULT_ROUTE_STATUS) continue;
        row[key] = value;
    }
    return row;
}

/** Full registry: same document, with every `routes` row normalized. */
export function normalizeRouteRegistry(raw) {
    return { ...raw, routes: (raw.routes || []).map(normalizeRoute) };
}

/** Registry in the form routes.json stores: every `routes` row minimized. */
export function minimizeRouteRegistry(registry) {
    return { ...registry, routes: (registry.routes || []).map(minimizeRoute) };
}

/** routes.json exactly as stored (minimal rows). Only writers and the shape checks need this. */
export const rawRouteRegistry = rawRegistry;

/** routes.json with every route filled in. What every reader uses. */
export const routeRegistry = normalizeRouteRegistry(rawRegistry);

export default routeRegistry;
