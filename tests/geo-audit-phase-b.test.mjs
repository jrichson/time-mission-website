import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { LOCATION_LANDMARK_TITLES_SNAPSHOT } from '../cms/migration-data/20261201_location_landmark_titles_snapshot';
import { SHORTER_VENUE_TITLES_SNAPSHOT } from '../cms/migration-data/20261211_shorter_venue_titles_snapshot';
import { SEARCH_SNIPPET_LENGTHS_SNAPSHOT } from '../cms/migration-data/20261229_search_snippet_lengths_snapshot';
import { visibleFaqSections } from '../src/lib/faq';
import {
    applyLocationPageCopy,
    locationPageFaqItems,
    locationPageH1,
} from '../src/lib/location-page-copy';
import { locationTeamSize } from '../src/lib/location-team-size';
import { buildFaqGraph, buildGroupEventGraph, buildLocationGraph } from '../src/lib/schema/graph';
import { localBusinessNode } from '../src/lib/schema/localBusiness';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');
const locations = JSON.parse(read('data/locations.json')).locations;
const seoRoutes = JSON.parse(read('src/data/site/seo-routes.json'));
const pageI18n = JSON.parse(read('src/data/site/page-i18n.json'));
const spanish = pageI18n._profiles.us.translations.es;
const bySlug = (slug) => locations.find((location) => location.slug === slug);

const LANDMARK_VENUES = ['philadelphia', 'west-nyack', 'mount-prospect', 'orland-park', 'lincoln', 'houston', 'dallas', 'edison'];
const COMING_SOON = ['boston', 'scottsdale'];
const wordCount = (text) => text.trim().split(/\s+/).length;
const nodesOfType = (graph, type) => graph['@graph'].filter((node) => node['@type'] === type);

describe('venue titles', () => {
    it.each(LANDMARK_VENUES)('%s names its state and landmark, in English and Spanish', (slug) => {
        const location = bySlug(slug);
        const { title } = seoRoutes[`/${slug}`];
        expect(title).toMatch(new RegExp(`^Time Mission ${location.shortName}, ${location.address.state} (at|in) `));
        // Long landmark names use the landmark's first word (Randhurst, Supercharged).
        const landmark = title.includes(location.landmark) ? location.landmark : location.landmark.split(' ')[0];
        expect(title).toContain(landmark);
        expect([...title].length).toBeLessThanOrEqual(60);
        expect(spanish[title]).toContain(landmark);
        expect(spanish[title]).not.toBe(title);
    });

    it('are the titles the CMS migration writes', () => {
        const migrated = Object.fromEntries(
            [...LOCATION_LANDMARK_TITLES_SNAPSHOT, ...SHORTER_VENUE_TITLES_SNAPSHOT, ...SEARCH_SNIPPET_LENGTHS_SNAPSHOT]
                .filter((page) => LANDMARK_VENUES.includes(page.path.slice(1)))
                .map((page) => [page.path, page.title]),
        );
        expect(Object.keys(migrated).sort()).toEqual(LANDMARK_VENUES.map((slug) => `/${slug}`).sort());
        for (const slug of LANDMARK_VENUES) expect(migrated[`/${slug}`]).toBe(seoRoutes[`/${slug}`].title);
    });

    it('leaves Manassas alone', () => {
        expect(seoRoutes['/manassas'].title).toBe('Time Mission Manassas, VA – 25+ Interactive Mission Rooms');
        expect(LOCATION_LANDMARK_TITLES_SNAPSHOT.some((page) => page.path === '/manassas')).toBe(false);
        // Its H1 keeps the wording it had before the venue pages shared one template: no landmark.
        expect(locationPageH1(bySlug('manassas'), 'Now Open')).toBe('Time Mission Manassas — 25+ Interactive Mission Rooms.');
    });
});

describe('venue H1 and About page paragraph', () => {
    it.each(LANDMARK_VENUES)('%s has an H1 with the brand, city and landmark', (slug) => {
        const location = bySlug(slug);
        const h1 = locationPageH1(location, 'Now Open');
        expect(h1.startsWith(`Time Mission ${location.shortName} `)).toBe(true);
        expect(h1).toContain(location.landmark);
        expect(spanish[h1]).toContain(location.landmark);
    });

    it.each(LANDMARK_VENUES)('%s opens with 40 to 60 words naming the venue, landmark, team size and session lengths', (slug) => {
        const location = bySlug(slug);
        const intro = location.pageIntro;
        const teamSize = locationTeamSize(location);
        expect(wordCount(intro)).toBeGreaterThanOrEqual(40);
        expect(wordCount(intro)).toBeLessThanOrEqual(60);
        expect(intro).toContain(location.name);
        expect(intro).toContain(location.landmark);
        expect(intro).toContain(`${teamSize.min} to ${teamSize.max}`);
        expect(intro).toMatch(/60, 90 (or|and) 120 minute/);
        expect(intro).toMatch(/birthday part/);
        expect(spanish[intro]).toContain(location.landmark);
        expect(spanish[intro]).toContain(`${teamSize.min} a ${teamSize.max}`);
    });

    it('gives every venue a different paragraph', () => {
        const intros = LANDMARK_VENUES.map((slug) => bySlug(slug).pageIntro);
        expect(new Set(intros).size).toBe(intros.length);
    });

    it.each(COMING_SOON)('%s keeps the default H1', (slug) => {
        const location = bySlug(slug);
        expect(locationPageH1(location, 'Coming Soon')).toBe(`${location.shortName} — 25+ Interactive Mission Rooms Coming Soon.`);
    });

    it('fills every token in the venue page template', () => {
        const template = read('src/partials/houston-main.frag.txt');
        for (const slug of ['philadelphia', 'west-nyack', 'mount-prospect', 'lincoln', 'manassas', 'houston', 'orland-park', 'edison', 'dallas', 'boston']) {
            const { html } = applyLocationPageCopy(template, bySlug(slug), 'Now Open');
            expect(html).not.toMatch(/\{\{LOCATION_(H1|FAQ_ITEMS)\}\}/);
            expect(html.match(/<h1/g)).toHaveLength(1);
        }
    });
});

describe('venue FAQ block', () => {
    it('shows the same questions as before the move to data', () => {
        const questions = (slug) => locationPageFaqItems(bySlug(slug)).map((item) => item.q);
        const terms = 'What are the purchase terms and conditions?';
        expect(questions('philadelphia')).toEqual(['How long is a session?', 'What ages can play?', 'Do I need to book in advance?']);
        expect(questions('manassas')).toEqual(['How long is a session?', 'What ages can play?', 'Do I need to book in advance?', terms]);
        expect(questions('houston')).toEqual(['How long is a session?', 'What ages can play?', 'Can I book now?']);
        expect(questions('orland-park')).toEqual(['How long is a session?', 'What ages can play?', 'Can I book now?', terms]);
        expect(questions('boston')).toEqual(['How long is a session?', 'What ages can play?', 'When can I book?']);
        expect(locationPageFaqItems(bySlug('nashville'))[2].a).toContain('Online booking is available');
    });

    it('marks up exactly the questions the page shows and ties them to the venue', () => {
        const location = bySlug('mount-prospect');
        const { html, faqItems } = applyLocationPageCopy(read('src/partials/houston-main.frag.txt'), location, 'Now Open');
        const graph = buildLocationGraph('mount-prospect', '/mount-prospect', [], faqItems);
        const [faq] = nodesOfType(graph, 'FAQPage');
        const [business] = nodesOfType(graph, 'EntertainmentBusiness');
        expect(html.match(/class="mini-faq-item"/g)).toHaveLength(faqItems.length);
        expect(faq.mainEntity.map((question) => question.name)).toEqual(faqItems.map((item) => item.q));
        expect(faq.about).toEqual({ '@id': business['@id'] });
    });

    it('adds no FAQ markup for a partial that keeps hand-written questions', () => {
        const { faqItems } = applyLocationPageCopy('<div class="mini-faq-item"></div>', bySlug('houston'), 'Now Open');
        expect(faqItems).toEqual([]);
        expect(nodesOfType(buildLocationGraph('houston', '/houston', [], faqItems), 'FAQPage')).toHaveLength(0);
    });
});

describe('/faq markup', () => {
    it('has one question per visible item', () => {
        const items = visibleFaqSections().flatMap((section) => section.items);
        const [faq] = nodesOfType(buildFaqGraph(items), 'FAQPage');
        expect(items.length).toBeGreaterThan(50);
        expect(faq.mainEntity).toHaveLength(items.length);
    });

    it('stays off group pages', () => {
        const graph = buildGroupEventGraph({
            canonicalPath: '/groups/birthdays',
            crumbs: [{ label: 'Home', href: '/' }, { label: 'Groups', href: '/groups' }],
            serviceName: 'Birthday parties',
            serviceType: 'Birthday party',
            serviceDescription: 'Birthday parties at Time Mission.',
        });
        expect(nodesOfType(graph, 'FAQPage')).toHaveLength(0);
    });
});

describe('Google profile link and containing place', () => {
    const PROFILED = ['manassas', 'philadelphia', 'west-nyack', 'mount-prospect', 'orland-park', 'lincoln', 'houston', 'dallas'];

    it.each(PROFILED)('%s links one Google profile', (slug) => {
        const node = localBusinessNode(bySlug(slug), `/${slug}`);
        expect(node.sameAs).toHaveLength(1);
        expect(node.sameAs[0]).toMatch(/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=[^&]+&query_place_id=ChIJ[\w-]+$/);
    });

    it('gives every venue its own profile', () => {
        const links = PROFILED.map((slug) => bySlug(slug).googleMapsUrl);
        expect(new Set(links).size).toBe(PROFILED.length);
    });

    it('links none for Edison, which has no profile of its own', () => {
        expect(localBusinessNode(bySlug('edison'), '/edison').sameAs).toBeUndefined();
    });

    it.each([
        ['west-nyack', 'Palisades Center'],
        ['mount-prospect', 'Randhurst Village'],
        ['orland-park', 'Orland Square'],
        ['lincoln', 'R1 Indoor Karting'],
        ['houston', "Marq'E"],
        ['dallas', 'Mockingbird Station'],
        ['edison', 'Supercharged Entertainment'],
        ['manassas', 'Manassas Mall'],
    ])('%s is contained in %s', (slug, place) => {
        expect(localBusinessNode(bySlug(slug), `/${slug}`).containedInPlace).toEqual({ '@type': 'Place', name: place });
    });

    it('names no containing place for Philadelphia, which is on the street', () => {
        expect(localBusinessNode(bySlug('philadelphia'), '/philadelphia').containedInPlace).toBeUndefined();
    });
});

describe('Escape-room alternative section', () => {
    it('is on no venue page', () => {
        const venueSources = [
            ...fs.readdirSync('src/pages').filter((file) => file.endsWith('.astro')).map((file) => `src/pages/${file}`),
            ...fs.readdirSync('src/partials').filter((file) => file.endsWith('.frag.txt')).map((file) => `src/partials/${file}`),
        ];
        for (const file of venueSources) {
            expect(read(file), file).not.toContain('escape-alternative');
            expect(read(file), file).not.toContain('AN ESCAPE ROOM ALTERNATIVE');
        }
    });
});
