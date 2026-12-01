import type { LocationRecord } from '../data/locations';
import faqData from '../data/site/location-page-faqs.json';
import { locationPurchaseTermsFaq } from './location-policy-faq';
import { hasTicketBooking, locationOpeningDateText, locationOpeningLabel } from './location-status';
import { locationSignupUrl } from './location-view';
import { formatPrice, priceBasisNote, venuePrices } from './venue-prices';
import { venueFactFaqItems, withVenueFactsSection } from './venue-facts';

/**
 * Copy on a venue page that comes from the location record: the H1, the local opening
 * paragraph, ticket prices, the Google rating line and the FAQ block. Both page shells and the FAQ markup read it from here,
 * so the visible page and its JSON-LD cannot drift apart.
 */

export interface LocationFaqItem {
    q: string;
    a: string;
    /** Answered from the venue's local facts; translated from the CMS at the localization step. */
    fact?: true;
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/** The venue's stored H1, or the shared partial's default for venues without one. */
export function locationPageH1(location: LocationRecord, statusLabel: string): string {
    return location.pageH1?.trim() || `${location.shortName} — 25+ Interactive Mission Rooms ${statusLabel}.`;
}

/** The opening paragraph as HTML. Empty for venues that are not open or have no paragraph. */
export function locationIntroHtml(location: LocationRecord): string {
    const intro = location.pageIntro?.trim();
    if (!intro || location.status !== 'open') return '';
    return `            <p class="welcome-text welcome-local-intro">${escapeHtml(intro)}</p>\n`;
}

/**
 * "From" prices per session length, with the date they were read from the checkout.
 * Amounts and the date sit in data-page-i18n="ignore" elements so a price refresh never
 * changes a translated string. Empty when the venue has no readable price.
 */
export function locationPricesHtml(location: LocationRecord): string {
    const prices = venuePrices(location);
    if (!prices) return '';
    const rows = prices.sessions
        .map(
            (session) =>
                `                    <li><span class="location-prices-length">${session.minutes} minutes</span> <span class="location-prices-from">from</span> <strong data-page-i18n="ignore">${formatPrice(session.price, prices.currency)}</strong></li>`,
        )
        .join('\n');
    return `            <div class="location-prices" data-tm-location-prices="${escapeHtml(location.slug)}">
                <p class="location-prices-title">Ticket prices</p>
                <ul class="location-prices-list">
${rows}
                </ul>
                <p class="location-prices-note">${priceBasisNote(prices)} <time data-page-i18n="ignore" datetime="${escapeHtml(prices.checkedOn)}">${escapeHtml(prices.checkedOn)}</time></p>
            </div>
`;
}

/**
 * Placeholder for the live Google rating. js/venue-rating.js fills and shows it when
 * /api/venue-rating answers; if that fails it stays hidden. Nothing is stored in the page.
 */
export function locationRatingHtml(location: LocationRecord): string {
    const profileUrl = location.googleMapsUrl?.trim();
    if (!profileUrl || location.status !== 'open') return '';
    return `            <p class="location-rating" data-tm-venue-rating="${escapeHtml(location.slug)}" hidden><span>Rated</span> <strong data-tm-rating-value data-page-i18n="ignore"></strong> <span>out of 5 on</span> <a href="${escapeHtml(profileUrl)}" target="_blank" rel="noopener" data-page-i18n="ignore">Google</a> <span>based on</span> <span data-tm-rating-count data-page-i18n="ignore"></span> <span>reviews</span></p>
`;
}

/** Whether tickets can be bought yet, and where to look if not. */
export function locationBookingStatusFaq(location: LocationRecord): LocationFaqItem {
    const shortName = location.shortName;
    if (hasTicketBooking(location)) {
        const openingLabel = location.status === 'open' ? '' : locationOpeningLabel(location);
        return {
            q: 'Can I book now?',
            a: openingLabel
                ? `${shortName} opens ${locationOpeningDateText(location)}. Online booking is available now, so use Book Now to choose your date and time through our secure checkout.`
                : `Yes. Online booking is available for ${shortName}. Use Book Now to choose your date and time through our secure checkout.`,
        };
    }
    if (String(location.externalUrl || '').trim()) {
        return {
            q: 'Where can I get location updates?',
            a: `Visit the ${location.venueName || shortName} website for opening updates and location details.`,
        };
    }
    return {
        q: 'When can I book?',
        a: locationSignupUrl(location)
            ? `Booking opens closer to launch. Use Ticket Sign-Up to hear first when ${shortName} tickets go on sale.`
            : `Booking opens closer to launch. Contact the ${shortName} team for opening updates and launch timing.`,
    };
}

/** The questions shown in the venue page's FAQ block, in display order. */
export function locationPageFaqItems(location: LocationRecord): LocationFaqItem[] {
    const { items, advanceBookingLocations } = faqData;
    const bookingItem = advanceBookingLocations.includes(location.slug)
        ? items.advanceBooking
        : locationBookingStatusFaq(location);
    const purchaseTerms = locationPurchaseTermsFaq(location);
    return [
        items.sessionLength,
        items.ages,
        bookingItem,
        ...venueFactFaqItems(location),
        ...(purchaseTerms ? [purchaseTerms] : []),
    ];
}

export function locationFaqItemsHtml(items: LocationFaqItem[]): string {
    return items
        .map(
            (item) => `            <div class="mini-faq-item">
                <button class="mini-faq-q">
                    ${item.fact ? `<span data-i18n-fact>${escapeHtml(item.q)}</span>` : escapeHtml(item.q)}
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
                </button>
                <div class="mini-faq-a">
                    <p${item.fact ? ' data-i18n-fact' : ''}>${escapeHtml(item.a)}</p>
                </div>
            </div>`,
        )
        .join('\n\n');
}

export const LOCATION_FAQ_ITEMS_TOKEN = '{{LOCATION_FAQ_ITEMS}}';

/**
 * Fills the tokens for the H1, opening paragraph and FAQ block. A partial without the
 * FAQ token keeps its hand-written questions, and returns no items so no FAQ markup is
 * generated for it.
 */
export function applyLocationPageCopy(
    html: string,
    location: LocationRecord,
    statusLabel: string,
): { html: string; faqItems: LocationFaqItem[] } {
    const faqItems = html.includes(LOCATION_FAQ_ITEMS_TOKEN) ? locationPageFaqItems(location) : [];
    return {
        faqItems,
        html: withVenueFactsSection(html, location)
            .replaceAll('{{LOCATION_H1}}', escapeHtml(locationPageH1(location, statusLabel)))
            .replaceAll('{{LOCATION_INTRO}}', locationIntroHtml(location))
            .replaceAll('{{LOCATION_PRICES}}', locationPricesHtml(location))
            .replaceAll('{{LOCATION_RATING}}', locationRatingHtml(location))
            .replaceAll(LOCATION_FAQ_ITEMS_TOKEN, locationFaqItemsHtml(faqItems)),
    };
}
