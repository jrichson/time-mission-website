import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { localBusinessNode } from '../src/lib/schema/localBusiness';
import { buildLocationsAnswer, locationsAnswerLists } from '../src/lib/locations-answer.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const locations = JSON.parse(fs.readFileSync(path.join(root, 'data/locations.json'), 'utf8')).locations;
const bySlug = (slug) => locations.find((location) => location.slug === slug);

describe('generated Locations answer', () => {
    it('names every open US venue and every coming-soon US venue', () => {
        const { text } = buildLocationsAnswer(locations);
        const us = locations.filter((location) => location.region === 'us');
        for (const location of us.filter((item) => item.status === 'open' || item.status === 'coming-soon')) {
            expect(text).toContain(location.shortName);
        }
    });

    it('moves a venue between lists when only its status changes', () => {
        const changed = locations.map((location) =>
            location.slug === 'edison' ? { ...location, status: 'coming-soon' } : location,
        );
        expect(locationsAnswerLists(locations).openUs).toContain('Edison');
        expect(locationsAnswerLists(changed).openUs).not.toContain('Edison');
        expect(locationsAnswerLists(changed).comingSoon).toContain('Edison');
    });

    it('leaves out a list that has no venues', () => {
        const openOnly = locations.filter((location) => location.status === 'open' && location.region === 'us');
        const { text } = buildLocationsAnswer(openOnly);
        expect(text).not.toContain('Coming soon:');
        expect(text).not.toContain('Open in Europe');
    });

    it('wraps venue lists so page translation leaves the names alone', () => {
        const { textHtml } = buildLocationsAnswer(locations);
        expect(textHtml).toContain('<strong data-page-i18n="ignore">');
    });
});

describe('Edison business markup', () => {
    it('is emitted and names Supercharged Entertainment as the containing place', () => {
        const node = localBusinessNode(bySlug('edison'), '/edison');
        expect(node).not.toBeNull();
        expect(node.containedInPlace).toEqual({ '@type': 'Place', name: 'Supercharged Entertainment' });
        expect(node.geo.latitude).toBeCloseTo(40.52, 2);
        expect(node.url.endsWith('/edison')).toBe(true);
    });

    it('still takes the containing place from localFacts for venues that have them', () => {
        const node = localBusinessNode(bySlug('manassas'), '/manassas');
        expect(node.containedInPlace?.name).toBe(bySlug('manassas').localFacts.containedIn);
    });
});

describe('Dallas address', () => {
    it('reads Suite 210 in the record and its map link', () => {
        const dallas = bySlug('dallas');
        expect(dallas.address.line2).toBe('Suite 210');
        expect(dallas.mapUrl).toContain('Suite+210');
        expect(JSON.stringify(dallas)).not.toContain('200 & 201');
    });
});
