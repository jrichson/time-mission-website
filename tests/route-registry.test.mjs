import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  DERIVED_ROUTE_FIELDS,
  defaultRedirectSources,
  minimizeRoute,
  minimizeRouteRegistry,
  normalizeRoute,
  normalizeRouteRegistry,
  rawRouteRegistry,
  routeIdFor,
  routeOutputFileFor,
  routeRegistry,
} from '../src/lib/route-registry.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const storedText = fs.readFileSync(path.join(root, 'src/data/routes.json'), 'utf8');
const stored = JSON.parse(storedText);

describe('route registry loader', () => {
  it('loads routes.json as stored', () => {
    expect(rawRouteRegistry).toEqual(stored);
  });

  it('stores every route minimal: no field equal to what the loader would fill', () => {
    for (const row of stored.routes) {
      expect(minimizeRoute(row), row.canonicalPath).toEqual(row);
    }
    expect(`${JSON.stringify(minimizeRouteRegistry(stored), null, 2)}\n`).toBe(storedText);
  });

  it('fills every omitted field from the canonical path', () => {
    expect(routeRegistry.routes).toHaveLength(stored.routes.length);
    stored.routes.forEach((row, index) => {
      const route = routeRegistry.routes[index];
      const { canonicalPath } = row;
      expect(route.canonicalPath).toBe(canonicalPath);
      expect(route.id).toBe(row.id ?? routeIdFor(canonicalPath));
      expect(route.outputFile).toBe(row.outputFile ?? routeOutputFileFor(canonicalPath));
      expect(route.redirectSources).toEqual(row.redirectSources ?? defaultRedirectSources(canonicalPath));
      expect(route.sitemap).toBe(row.sitemap ?? true);
      expect(route.status).toBe(row.status ?? 301);
      for (const [key, value] of Object.entries(row)) expect(route[key], `${canonicalPath} ${key}`).toEqual(value);
      for (const key of DERIVED_ROUTE_FIELDS) expect(route, canonicalPath).toHaveProperty(key);
    });
  });

  it('derives ids, output files and .html redirects the way routes always spelled them', () => {
    expect(routeIdFor('/')).toBe('home');
    expect(routeOutputFileFor('/')).toBe('index.html');
    expect(defaultRedirectSources('/')).toEqual(['/index.html']);
    for (const { canonicalPath } of stored.routes.filter((row) => row.canonicalPath !== '/')) {
      expect(routeIdFor(canonicalPath)).toBe(canonicalPath.slice(1).replaceAll('/', '-'));
      expect(routeOutputFileFor(canonicalPath)).toBe(`${canonicalPath.slice(1)}.html`);
      expect(defaultRedirectSources(canonicalPath)).toEqual([`${canonicalPath}.html`]);
    }
  });

  it('round-trips: minimizing then normalizing gives the same full route, field order included', () => {
    for (const route of routeRegistry.routes) {
      expect(JSON.stringify(normalizeRoute(minimizeRoute(route)))).toBe(JSON.stringify(route));
    }
    expect(normalizeRouteRegistry(stored)).toEqual(routeRegistry);
  });

  it('keeps a field that differs from the default', () => {
    const route = normalizeRoute({ canonicalPath: '/x/y', sitemap: false, status: 302, outputFile: 'x/y/index.html' });
    expect(route).toMatchObject({ id: 'x-y', sitemap: false, status: 302, outputFile: 'x/y/index.html' });
    expect(minimizeRoute(route)).toEqual({ canonicalPath: '/x/y', outputFile: 'x/y/index.html', sitemap: false, status: 302 });
  });
});
