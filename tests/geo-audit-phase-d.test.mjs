import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { PRESS_COVERAGE_SNAPSHOT } from '../cms/migration-data/20261201_press_coverage_snapshot';
import { openingDateLabel, venueOpenings, venueOpeningsSectionHtml } from '../src/lib/venue-openings';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');
const locations = JSON.parse(read('data/locations.json')).locations;
const pressFallback = JSON.parse(read('src/data/site/press-coverage.json')).items;
const spanish = JSON.parse(read('src/data/site/page-i18n.json'))._profiles.us.translations.es;

describe('About page openings', () => {
    it('lists the nine open US venues with the dates Time Mission confirmed, oldest first', () => {
        const list = venueOpenings(locations).map((location) => [location.slug, location.openedOn]);
        expect(list).toEqual([
            ['lincoln', '2021-04'],
            ['west-nyack', '2022-12-11'],
            ['manassas', '2025-01'],
            ['philadelphia', '2025-10-17'],
            ['mount-prospect', '2025-12-10'],
            ['houston', '2026-06-05'],
            ['orland-park', '2026-06-11'],
            ['edison', '2026-09-23'],
            ['dallas', '2026-11-13'],
        ]);
    });

    it('formats full dates and month-only dates', () => {
        expect(openingDateLabel('2022-12-11')).toBe('December 11, 2022');
        expect(openingDateLabel('2021-04')).toBe('April 2021');
        expect(() => openingDateLabel('Spring 2021')).toThrow();
    });

    it('has a Spanish date for every listed opening', () => {
        for (const location of venueOpenings(locations)) {
            expect(spanish[openingDateLabel(location.openedOn)]).toBeTruthy();
        }
    });

    it('notes the name Lincoln opened under', () => {
        expect(venueOpeningsSectionHtml(locations)).toMatch(/Opened as<\/span> <span[^>]*>TimeZone<\/span>/);
    });

    it('renders nothing when no venue has a date', () => {
        expect(venueOpeningsSectionHtml(locations.map(({ openedOn, ...rest }) => rest))).toBe('');
    });
});

describe('press coverage', () => {
    it('stores each article in the CMS migration and the fallback file with the same facts', () => {
        const fallbackById = new Map(pressFallback.map((item) => [item.id, item]));
        for (const article of PRESS_COVERAGE_SNAPSHOT) {
            expect(fallbackById.get(article.id)).toEqual(article);
            expect(article.publishDateIso).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            expect(article.href).toMatch(/^https:\/\//);
            expect(article.href).not.toMatch(/timemission\.com/);
            expect(fs.existsSync(path.join(root, article.image))).toBe(true);
        }
    });

    it('has no duplicate articles and lists newest first', () => {
        const ids = pressFallback.map((item) => item.id);
        const urls = pressFallback.map((item) => item.href);
        expect(new Set(ids).size).toBe(ids.length);
        expect(new Set(urls).size).toBe(urls.length);
        const dates = pressFallback.map((item) => item.publishDateIso);
        expect([...dates].sort().reverse()).toEqual(dates);
    });

    it('registers the migration', () => {
        expect(read('cms/migrations/index.ts')).toContain("name: '20261201_100000_press_coverage'");
    });
});

describe('spam-trap fields', () => {
    it('are out of the tab order and hidden from screen readers on every form', () => {
        const files = [
            ...fs.readdirSync(path.join(root, 'src/partials')).map((name) => `src/partials/${name}`),
            ...['src/pages/locations.astro', 'src/pages/faq.astro', 'src/components/KlaviyoEmbedForm.astro'],
        ];
        let seen = 0;
        for (const file of files) {
            const source = read(file);
            for (const match of source.matchAll(/<input name="bot-field"[^>]*>/g)) {
                seen += 1;
                expect(match[0], file).toContain('tabindex="-1"');
                const before = source.slice(Math.max(0, match.index - 300), match.index);
                expect(before, file).toMatch(/aria-hidden="true"/);
            }
        }
        expect(seen).toBeGreaterThan(15);
    });
});

describe('mobile hero video', () => {
    it('starts on phones only on real input, never on a programmatic scroll', () => {
        const runtime = read('js/page-widgets-hero-video.js');
        expect(runtime).toContain("['pointerdown', 'touchstart', 'wheel', 'keydown']");
        expect(runtime).not.toMatch(/'scroll'/);
        expect(runtime).toContain("matchMedia('(max-width: 768px)')");
    });
});
