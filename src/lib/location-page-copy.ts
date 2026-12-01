import type { LocationRecord } from '../data/locations';
import faqData from '../data/site/location-page-faqs.json';
import { locationPurchaseTermsFaq } from './location-policy-faq';
import { hasTicketBooking, locationOpeningDateText, locationOpeningLabel } from './location-status';
import { locationSignupUrl } from './location-view';

/**
 * Copy on a venue page that comes from the location record: the H1, the local opening
 * paragraph and the FAQ block. Both page shells and the FAQ markup read it from here,
 * so the visible page and its JSON-LD cannot drift apart.
 */

export interface LocationFaqItem {
    q: string;
    a: string;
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
    return [items.sessionLength, items.ages, bookingItem, ...(purchaseTerms ? [purchaseTerms] : [])];
}

export function locationFaqItemsHtml(items: LocationFaqItem[]): string {
    return items
        .map(
            (item) => `            <div class="mini-faq-item">
                <button class="mini-faq-q">
                    ${escapeHtml(item.q)}
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
                </button>
                <div class="mini-faq-a">
                    <p>${escapeHtml(item.a)}</p>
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
        html: html
            .replaceAll('{{LOCATION_H1}}', escapeHtml(locationPageH1(location, statusLabel)))
            .replaceAll('{{LOCATION_INTRO}}', locationIntroHtml(location))
            .replaceAll(LOCATION_FAQ_ITEMS_TOKEN, locationFaqItemsHtml(faqItems)),
    };
}
