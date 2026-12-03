import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
    clubSpeedSessionPrices,
    priceSourceFor,
    rollerSessionPrices,
} from '../scripts/lib/venue-prices.mjs';
import { localBusinessNode } from '../src/lib/schema/localBusiness';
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

describe('prices in markup and AI files', () => {
    it('uses euros for a European venue', () => {
        expect(localBusinessNode(bySlug('brussels'), '/brussels').makesOffer[0]).toMatchObject({ priceCurrency: 'EUR', price: '24.99' });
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
});
