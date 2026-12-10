import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
    SEO_LANDING_KINDS,
    buildSeoLandingPages,
    collectCopyPairs,
    seoLandingLocations,
    spanishHoursLabel,
} from '../src/lib/seo-landing/pages.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const locations = JSON.parse(fs.readFileSync(path.join(root, 'data/locations.json'), 'utf8')).locations;
const pages = buildSeoLandingPages(locations, 'us');

describe('SEO landing pages', () => {
    it('are registered (routes, SEO, redirects, Spanish copy, page stubs)', () => {
        expect(() => execFileSync('node', ['scripts/sync-seo-landing-pages.mjs', '--check'], { cwd: root, stdio: 'pipe' })).not.toThrow();
    });

    it('cover every open US location and skip coming-soon and EU locations', () => {
        const open = seoLandingLocations(locations, 'us').map((location) => location.slug);
        expect(open.length).toBeGreaterThan(0);
        for (const location of locations) {
            const shouldHave = location.region === 'us' && location.status === 'open';
            for (const kind of SEO_LANDING_KINDS) {
                const exists = pages.some((page) => page.canonicalPath === `/${location.slug}/${kind}`);
                expect(exists, `/${location.slug}/${kind}`).toBe(shouldHave);
            }
        }
        expect(pages.some((page) => page.canonicalPath === '/time-mission-vs-escape-rooms')).toBe(true);
        expect(pages.some((page) => page.canonicalPath === '/chicago')).toBe(true);
    });

    it('give every location page a Book Now for that location and a link back to the main location page', () => {
        for (const page of pages.filter((entry) => entry.locationSlug)) {
            expect(page.hero.ctas.some((cta) => cta.locationSlug === page.locationSlug && cta.kind !== 'groups')).toBe(true);
            const links = page.sections.filter((section) => section.type === 'links').flatMap((section) => section.links);
            expect(links.map((link) => link.href)).toContain(`/${page.locationSlug}`);
        }
    });

    it('do not state prices', () => {
        for (const page of pages) {
            for (const pair of collectCopyPairs(page)) {
                expect(pair.en, page.canonicalPath).not.toMatch(/[$€£]\s?\d/);
                expect(pair.es, page.canonicalPath).not.toMatch(/[$€£]\s?\d/);
            }
        }
    });

    it('have unique titles and descriptions within SEO limits', () => {
        const titles = new Set();
        const descriptions = new Set();
        for (const page of pages) {
            expect(page.seo.title.en.length, page.canonicalPath).toBeLessThanOrEqual(70);
            expect(page.seo.description.en.length, page.canonicalPath).toBeLessThanOrEqual(200);
            titles.add(page.seo.title.en);
            descriptions.add(page.seo.description.en);
        }
        expect(titles.size).toBe(pages.length);
        expect(descriptions.size).toBe(pages.length);
    });

    it('translate hours labels into Spanish', () => {
        expect(spanishHoursLabel('12pm - 10pm')).toBe('12 p. m. - 10 p. m.');
        expect(spanishHoursLabel('11am - Midnight')).toBe('11 a. m. - medianoche');
    });
});
