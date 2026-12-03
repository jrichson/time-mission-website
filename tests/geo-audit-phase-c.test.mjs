import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { venueRating } from '../functions/_shared/venue-rating.mjs';
import places from '../functions/_shared/venue-rating-places.json';
import {
    clubSpeedSessionPrices,
    priceSourceFor,
    rollerSessionPrices,
} from '../scripts/lib/venue-prices.mjs';
import { locationPricesHtml, locationRatingHtml } from '../src/lib/location-page-copy';
import { localBusinessNode } from '../src/lib/schema/localBusiness';
import { venueAboutSectionsHtml, venueOpenings, venueOpeningsSectionHtml } from '../src/lib/venue-openings';
import { ticketPriceMarkdown, venuePrices } from '../src/lib/venue-prices';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');
const locations = JSON.parse(read('data/locations.json')).locations;
const priceFile = JSON.parse(read('src/data/site/venue-prices.json'));
const manualPrices = JSON.parse(read('src/data/site/venue-prices-manual.json')).venues;
const bySlug = (slug) => locations.find((location) => location.slug === slug);

const rollerGroup = (name, duration, cost, extra = {}, ticket = {}) => ({
    type: 'sessionpass',
    name,
    duration,
    products: [{ cost, groupSize: 1, isSuspended: false, isTaxInclusive: false, ...ticket }],
    ...extra,
});

describe('reading prices from a Roller checkout', () => {
    it('takes the lowest tier of each standard session', () => {
        const products = [
            rollerGroup('60 Minute Session', 60, 34.95, {}, { pricingRule: { timeTiers: [{ price: 39.95 }, { price: 32.95 }] } }),
            rollerGroup('90 Minutes', 90, 44.95),
            rollerGroup('120 Minute Session', 120, 54.95),
        ];
        expect(rollerSessionPrices(products)).toEqual([
            { minutes: 60, price: 32.95 },
            { minutes: 90, price: 44.95 },
            { minutes: 120, price: 54.95 },
        ]);
    });

    it('ignores add-on time, promotions, gift cards and suspended tickets', () => {
        const products = [
            rollerGroup('60 Minute Additional Time', 60, 20),
            rollerGroup('60 Minutes - Grand Opening', 60, 19.95),
            { type: 'giftcard', name: '60 Minutes', duration: 60, products: [{ cost: 25, groupSize: 1 }] },
            rollerGroup('90 Minutes', 90, 39.95, {}, { isSuspended: true }),
            rollerGroup('120 Minutes', 120, 44.95),
        ];
        expect(rollerSessionPrices(products)).toEqual([{ minutes: 120, price: 44.95 }]);
    });

    it('leaves a session out when two products claim it', () => {
        const products = [rollerGroup('60 Minutes', 60, 30), rollerGroup('60 Minute Session', 60, 35)];
        expect(rollerSessionPrices(products)).toEqual([]);
    });

    it('returns nothing for an error payload', () => {
        expect(rollerSessionPrices({ message: 'Unauthorized' })).toEqual([]);
    });
});

describe('reading prices from a Club Speed checkout', () => {
    it('takes plain sessions and ignores combination packages', () => {
        const payload = { data: { data: [
            { offeringName: 'Time Mission - 60 min session', price: 27 },
            { offeringName: 'Time Mission - 90 min session', price: 33 },
            { offeringName: '1 Kart Race & 90 min Time Mission (Rookie 12+)', price: 60 },
        ] } };
        expect(clubSpeedSessionPrices(payload)).toEqual([{ minutes: 60, price: 27 }, { minutes: 90, price: 33 }]);
    });
});

describe('price sources', () => {
    it('finds the Roller key in a checkout address, including Dallas on the Roller host', () => {
        expect(priceSourceFor(bySlug('houston')).request.headers['x-api-key']).toBe('timemissionhouston');
        expect(priceSourceFor(bySlug('dallas')).provider).toBe('roller');
        expect(priceSourceFor(bySlug('lincoln')).provider).toBe('clubspeed');
    });

    it('has none for checkouts that publish no price list', () => {
        expect(priceSourceFor(bySlug('west-nyack'))).toBeNull();
        expect(priceSourceFor(bySlug('edison'))).toBeNull();
    });
});

describe('stored prices', () => {
    it('are dated, belong to open venues and use the region\'s currency', () => {
        for (const [slug, entry] of Object.entries(priceFile.venues)) {
            const location = bySlug(slug);
            expect(location.status).toBe('open');
            expect(entry.currency).toBe(location.region === 'us' ? 'USD' : 'EUR');
            // US checkouts add tax; the European ones show it in the price.
            expect(entry.taxIncluded).toBe(location.region !== 'us');
            expect(entry.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            expect(entry.sessions.length).toBeGreaterThan(0);
            for (const session of entry.sessions) expect(session.price).toBeGreaterThan(0);
        }
    });

    it('use the venue-confirmed figures only where the checkout publishes none', () => {
        for (const [slug, confirmed] of Object.entries(manualPrices)) {
            expect(priceSourceFor(bySlug(slug))).toBeNull();
            expect(priceFile.venues[slug].sessions).toEqual(confirmed.sessions);
            expect(priceFile.venues[slug].checkedOn).toBe(confirmed.confirmedOn);
        }
    });
});

describe('ticket prices', () => {
    it('shows one row per stored session and the stored date', () => {
        const location = bySlug('houston');
        const prices = venuePrices(location);
        const html = locationPricesHtml(location);
        expect(html.match(/<li>/g)).toHaveLength(prices.sessions.length);
        expect(html).toContain(`datetime="${prices.checkedOn}"`);
        for (const session of prices.sessions) expect(html).toContain(`$${session.price.toFixed(2)}`);
    });

    it('keeps amounts and the date out of translated text', () => {
        const html = locationPricesHtml(bySlug('houston'));
        const translatable = html.replace(/<(strong|time)[^>]*data-page-i18n="ignore"[^>]*>[^<]*<\/\1>/g, '');
        expect(translatable).not.toMatch(/\$|\d{4}-\d{2}-\d{2}/);
    });

    it('shows euros and says tax is included for a European venue', () => {
        const html = locationPricesHtml(bySlug('brussels'));
        expect(html).toContain('€24.99');
        expect(html).toContain('Per person, tax included.');
        expect(html).not.toContain('$');
        expect(localBusinessNode(bySlug('brussels'), '/brussels').makesOffer[0]).toMatchObject({ priceCurrency: 'EUR', price: '24.99' });
    });

    it('shows nothing for a venue with no price, a coming-soon venue or a venue that closes', () => {
        expect(locationPricesHtml({ ...bySlug('houston'), slug: 'no-such-venue' })).toBe('');
        expect(locationPricesHtml(bySlug('boston'))).toBe('');
        expect(locationPricesHtml({ ...bySlug('houston'), status: 'temporarily-closed' })).toBe('');
    });

    it('adds an Offer per session to the business markup, and none without prices', () => {
        const offers = localBusinessNode(bySlug('houston'), '/houston').makesOffer;
        expect(offers).toHaveLength(venuePrices(bySlug('houston')).sessions.length);
        expect(offers[0]).toMatchObject({ '@type': 'Offer', priceCurrency: 'USD' });
        expect(offers[0].price).toMatch(/^\d+\.\d{2}$/);
        expect(localBusinessNode(bySlug('boston'), '/boston')).toBeNull();
        expect(venuePrices({ slug: 'no-such-venue', status: 'open' })).toBeNull();
    });

    it('lists a dollar amount in the AI files for every priced venue and no other', () => {
        const priced = (region, symbol) =>
            ticketPriceMarkdown(locations.filter((location) => (location.region === 'us') === (region === 'us')))
                .filter((line) => line.startsWith('| ') && line.includes(symbol));
        const count = (region) => Object.keys(priceFile.venues).filter((slug) => (bySlug(slug).region === 'us') === (region === 'us')).length;
        expect(priced('us', '$')).toHaveLength(count('us'));
        expect(priced('us', '€')).toHaveLength(0);
        expect(priced('eu', '€')).toHaveLength(count('eu'));
        expect(priced('eu', '$')).toHaveLength(0);
        expect(priced('eu', '€').find((line) => line.startsWith('| Antwerp |'))).toContain('see checkout');
        expect(ticketPriceMarkdown([{ slug: 'no-such-venue', status: 'open', shortName: 'Nowhere' }])).toEqual([]);
    });

    it('keeps the venue paragraph, prices and rating off the venue pages', () => {
        for (const partial of ['antwerp', 'philadelphia', 'west-nyack', 'mount-prospect', 'lincoln', 'manassas', 'houston']) {
            expect(read(`src/partials/${partial}-main.frag.txt`)).not.toMatch(/\{\{LOCATION_(INTRO|RATING|PRICES)\}\}/);
        }
    });

    it('gives each open venue a hidden About page block with its paragraph, rating line and prices', () => {
        const html = venueAboutSectionsHtml(locations);
        for (const location of venueOpenings(locations)) {
            const start = html.indexOf(`data-tm-venue-about="${location.slug}" hidden`);
            expect(start).toBeGreaterThan(-1);
            const block = html.slice(start, html.indexOf('</section>', start));
            if (location.pageIntro) expect(block).toContain(location.pageIntro.replace(/&/g, '&amp;'));
            if (location.googleMapsUrl) expect(block).toContain(`data-tm-venue-rating="${location.slug}"`);
            if (venuePrices(location)) expect(block).toContain(`data-tm-location-prices="${location.slug}"`);
        }
        expect(html).toContain('Time Mission Dallas is at Mockingbird Station');
        expect(venueOpeningsSectionHtml(locations)).not.toMatch(/data-tm-venue-rating|data-tm-location-prices|Mockingbird Station, 5321/);
    });
});

describe('rating line on the About page', () => {
    it('is hidden, empty and links to the Google profile until the endpoint answers', () => {
        const html = locationRatingHtml(bySlug('houston'));
        expect(html).toContain('data-tm-venue-rating="houston" hidden');
        expect(html).toContain(bySlug('houston').googleMapsUrl.replace(/&/g, '&amp;'));
        expect(html).toContain('>Google</a>');
        expect(html).not.toMatch(/\d\.\d/);
    });

    it('is absent for Edison and for coming-soon venues', () => {
        expect(locationRatingHtml(bySlug('edison'))).toBe('');
        expect(locationRatingHtml(bySlug('boston'))).toBe('');
    });

    it('covers exactly the venues that link a Google profile', () => {
        const profiled = Object.fromEntries(
            locations.filter((location) => location.googleMapsUrl).map((location) => [
                location.slug,
                new URL(location.googleMapsUrl).searchParams.get('query_place_id'),
            ]),
        );
        expect(places).toEqual(profiled);
    });

    it('puts no rating in the markup', () => {
        expect(JSON.stringify(localBusinessNode(bySlug('houston'), '/houston'))).not.toContain('aggregateRating');
    });
});

describe('/api/venue-rating', () => {
    const request = (query, method = 'GET') => new Request(`https://www.timemission.com/api/venue-rating${query}`, { method });
    const memoryCache = () => {
        const store = new Map();
        return {
            match: async (key) => store.get(key.url)?.clone(),
            put: async (key, response) => { store.set(key.url, response); },
        };
    };
    const google = (body, ok = true, status = 200) => vi.fn(async () => ({ ok, status, json: async () => body }));
    const env = { GOOGLE_PLACES_API_KEY: 'test-key' };

    it('returns rating and count for a known venue, asking Google only for those fields', async () => {
        const fetchImpl = google({ rating: 4.9, userRatingCount: 3214 });
        const response = await venueRating({ env, request: request('?location=houston') }, { fetchImpl, cache: memoryCache() });
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ location: 'houston', rating: 4.9, count: 3214, source: 'Google' });
        const [url, options] = fetchImpl.mock.calls[0];
        expect(url).toBe(`https://places.googleapis.com/v1/places/${places.houston}`);
        expect(options.headers['X-Goog-FieldMask']).toBe('rating,userRatingCount');
        expect(url).not.toContain('test-key');
    });

    it('does not call Google twice within the cache period', async () => {
        const fetchImpl = google({ rating: 4.8, userRatingCount: 120 });
        const cache = memoryCache();
        await venueRating({ env, request: request('?location=dallas') }, { fetchImpl, cache });
        const second = await venueRating({ env, request: request('?location=dallas') }, { fetchImpl, cache });
        expect(fetchImpl).toHaveBeenCalledTimes(1);
        expect((await second.json()).rating).toBe(4.8);
    });

    it.each(['?location=edison', '?location=not-a-venue', '?location=__proto__', ''])('answers 404 for %s without calling Google', async (query) => {
        const fetchImpl = google({ rating: 5, userRatingCount: 1 });
        const response = await venueRating({ env, request: request(query) }, { fetchImpl, cache: memoryCache() });
        expect(response.status).toBe(404);
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('returns an error and caches nothing when the key is missing or Google fails', async () => {
        const cache = memoryCache();
        const noKey = await venueRating({ env: {}, request: request('?location=houston') }, { fetchImpl: google({}), cache });
        expect(noKey.status).toBe(503);
        const failing = await venueRating({ env, request: request('?location=houston') }, { fetchImpl: google({}, false, 403), cache });
        expect(failing.status).toBe(502);
        expect(await failing.json()).toEqual({ error: 'google_error', status: 403 });
        const thrown = await venueRating({ env, request: request('?location=houston') }, { fetchImpl: vi.fn(async () => { throw new Error('down'); }), cache });
        expect(thrown.status).toBe(502);
        const empty = await venueRating({ env, request: request('?location=houston') }, { fetchImpl: google({}), cache });
        expect(empty.status).toBe(502);
        expect(await cache.match(new Request(`https://venue-rating.internal/${places.houston}`))).toBeUndefined();
    });

    it('accepts GET only', async () => {
        const response = await venueRating({ env, request: request('?location=houston', 'POST') }, { fetchImpl: google({}), cache: memoryCache() });
        expect(response.status).toBe(405);
    });
});
