import type { LocationRecord } from '../data/locations';
import priceData from '../data/site/venue-prices.json';

export interface VenueSessionPrice {
    minutes: number;
    price: number;
}

export interface VenuePrices {
    checkedOn: string;
    checkoutUrl: string;
    currency: string;
    /** European checkouts show tax-inclusive prices; US ones add tax and fees at checkout. */
    taxIncluded: boolean;
    sessions: VenueSessionPrice[];
}

type PriceFile = { venues: Record<string, VenuePrices> };

/** "From" prices for the venue, read from or confirmed against its checkout, or null. Only open venues show prices. */
export function venuePrices(location: Pick<LocationRecord, 'slug' | 'status'>): VenuePrices | null {
    const entry = (priceData as PriceFile).venues[location.slug];
    if (!entry || entry.sessions.length === 0 || location.status !== 'open') return null;
    return entry;
}

const SYMBOLS: Record<string, string> = { USD: '$', EUR: '€' };

export function formatPrice(price: number, currency: string): string {
    return `${SYMBOLS[currency] ?? `${currency} `}${price.toFixed(2)}`;
}

/** The sentence that says what the price leaves out. Fixed wording, so it can be translated once. */
export function priceBasisNote(prices: Pick<VenuePrices, 'taxIncluded'>): string {
    return prices.taxIncluded
        ? 'Per person, tax included. Prices checked on'
        : 'Per person. Tax and fees may be added at checkout. Prices checked on';
}

/**
 * Markdown section listing "from" prices for every venue that has them, for pricing.md
 * and llms-full.txt. Empty when no venue on this site has a price.
 */
export function ticketPriceMarkdown(locations: Array<Pick<LocationRecord, 'slug' | 'status' | 'shortName'>>): string[] {
    const rows = locations.flatMap((location) => {
        const prices = venuePrices(location);
        if (!prices) return [];
        const cell = (minutes: number) => {
            const session = prices.sessions.find((entry) => entry.minutes === minutes);
            return session ? `from ${formatPrice(session.price, prices.currency)}` : 'see checkout';
        };
        const tax = prices.taxIncluded ? 'included' : 'added at checkout';
        return [`| ${location.shortName} | ${cell(60)} | ${cell(90)} | ${cell(120)} | ${prices.currency} | ${tax} | ${prices.checkedOn} | ${prices.checkoutUrl} |`];
    });
    if (rows.length === 0) return [];
    return [
        '## Ticket Prices By Location',
        '',
        'Lowest standard price per person for each session length, read from each venue\'s own checkout, or confirmed by the venue, on the date shown. Prices can be higher at peak times. Where tax is added at checkout, fees may be added too. "See checkout" means the venue does not list a plain ticket of that length.',
        '',
        '| Location | 60 minutes | 90 minutes | 120 minutes | Currency | Tax | Checked on | Checkout |',
        '|---|---|---|---|---|---|---|---|',
        ...rows,
        '',
    ];
}
