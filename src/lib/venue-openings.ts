import type { LocationRecord } from '../data/locations';
import { locationPricesHtml, locationRatingHtml } from './location-page-copy';
import { isInternalLocation, activeSiteProfile } from './site-profile';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function escapeHtml(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** "December 11, 2022", or "April 2021" when only the month is known. */
export function openingDateLabel(openedOn: string): string {
    const match = openedOn.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
    if (!match) throw new Error(`openedOn must be YYYY-MM or YYYY-MM-DD, got ${openedOn}`);
    const month = MONTHS[Number(match[2]) - 1];
    return match[3] ? `${month} ${Number(match[3])}, ${match[1]}` : `${month} ${match[1]}`;
}

/** Venues this site hosts that have an opening date, oldest first. */
export function venueOpenings(locations: LocationRecord[]): LocationRecord[] {
    return locations
        .filter((location) => location.status === 'open' && location.openedOn && isInternalLocation(location, activeSiteProfile))
        .sort((a, b) => String(a.openedOn).localeCompare(String(b.openedOn)));
}

/**
 * The About page's dated list of openings. Empty on a site whose venues
 * have no dates (the EU site today), so the section is simply absent there. Place names
 * are not translated; dates, the fixed wording and the paragraphs are.
 */
export function venueOpeningsSectionHtml(locations: LocationRecord[]): string {
    const venues = venueOpenings(locations);
    if (venues.length === 0) return '';
    const items = venues
        .map((location) => {
            const place = `${location.address.city}, ${location.address.state}`;
            const placeName = location.landmark ?? location.containedIn ?? location.localFacts?.containedIn;
            const landmark = placeName ? `<span class="openings-landmark" data-page-i18n="ignore">${escapeHtml(placeName)}</span>` : '';
            const formerName = location.openedAsName
                ? `<span class="openings-note"><span>Opened as</span> <span data-page-i18n="ignore">${escapeHtml(location.openedAsName)}</span></span>`
                : '';
            return `                <li class="openings-item">
                    <time class="openings-date" datetime="${escapeHtml(String(location.openedOn))}">${openingDateLabel(String(location.openedOn))}</time>
                    <div class="openings-detail"><a class="openings-place" href="/${escapeHtml(location.slug)}" data-page-i18n="ignore">${escapeHtml(place)}</a>${landmark}${formerName}</div>
                </li>`;
        })
        .join('\n');
    return `
    <!-- Venue openings -->
    <section class="openings" aria-labelledby="openings-title">
        <div class="openings-inner reveal">
            <div class="section-badge">OUR STORY</div>
            <h2 class="section-title" id="openings-title">WHERE WE'VE OPENED</h2>
            <ol class="openings-list">
${items}
            </ol>
        </div>
    </section>
`;
}

/**
 * One block per open venue for the About page: its name, its own paragraph (address,
 * landmark, team size, session lengths), live Google rating and ticket prices. All start
 * hidden; js/venue-about.js shows only the block for the venue in the URL, so /dallas/about
 * shows Dallas and the plain /about shows none.
 */
export function venueAboutSectionsHtml(locations: LocationRecord[]): string {
    return venueOpenings(locations)
        .map((location) => {
            const intro = location.pageIntro?.trim();
            const rating = locationRatingHtml(location);
            const prices = locationPricesHtml(location);
            if (!intro && !rating && !prices) return '';
            return `
    <section class="venue-about" data-tm-venue-about="${escapeHtml(location.slug)}" hidden>
        <div class="venue-about-inner">
            <h2 class="section-title" data-page-i18n="ignore">${escapeHtml(location.name)}</h2>
${intro ? `            <p class="venue-about-intro">${escapeHtml(intro)}</p>\n` : ''}${rating}${prices}        </div>
    </section>
`;
        })
        .join('');
}
