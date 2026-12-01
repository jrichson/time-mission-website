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
    sessions: VenueSessionPrice[];
}

type PriceFile = {
    currency: string;
    venues: Record<string, { checkedOn: string; checkoutUrl: string; sessions: VenueSessionPrice[] }>;
};

/** "From" prices read from the venue's checkout, or null. Only open venues show prices. */
export function venuePrices(location: Pick<LocationRecord, 'slug' | 'status'>): VenuePrices | null {
    const { currency, venues } = priceData as PriceFile;
    const entry = venues[location.slug];
    if (!entry || entry.sessions.length === 0 || location.status !== 'open') return null;
    return { ...entry, currency };
}

export function formatUsd(price: number): string {
    return `$${price.toFixed(2)}`;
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
            return session ? `from ${formatUsd(session.price)}` : 'see checkout';
        };
        return [`| ${location.shortName} | ${cell(60)} | ${cell(90)} | ${cell(120)} | ${prices.checkedOn} | ${prices.checkoutUrl} |`];
    });
    if (rows.length === 0) return [];
    return [
        '## Ticket Prices By Location',
        '',
        'Lowest standard price per person for each session length, in US dollars, read from each venue\'s own checkout, or confirmed by the venue, on the date shown. Tax and fees may be added at checkout, and prices can be higher at peak times. Venues not listed do not publish a price list online.',
        '',
        '| Location | 60 minutes | 90 minutes | 120 minutes | Checked on | Checkout |',
        '|---|---|---|---|---|---|',
        ...rows,
        '',
    ];
}
