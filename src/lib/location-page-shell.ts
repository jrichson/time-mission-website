import { allLocations, type LocationRecord } from '../data/locations';
import { definePage } from './define-page';
import { comingSoonLocationPageTaglines, locationPageTaglines } from './location-page-registry';
import { hasTicketBooking, locationDisplayStatus, locationOpeningDateText, locationOpeningLabel } from './location-status';
import { locationCtaView, locationSignupFormId } from './location-view';
import { buildLocationGraph, serializeGraph } from './schema/graph';
import { getSeoForRoute } from './seo/catalog';
import { applyLocationPageCopy, locationPageFaqItems, type LocationFaqItem } from './location-page-copy';
import { locationTeamSize } from './location-team-size';
import { withVenueMissions } from './mission-carousel';
import { applyTmMediaBase } from './tm-media';
import { LOCAL_GROUP_TYPES, hasLocalGroupPage, localGroupPath } from './local-venue-pages';
import routes from './route-registry.mjs';
import indexMainRaw from '../partials/index-main.frag.txt?raw';
import locationMainRaw from '../partials/houston-main.frag.txt?raw';
import venueReviews from '../data/venue-reviews.json';
import { activeSiteProfile, routeServesProfile } from './site-profile';
import { SEO_LANDING_SUBPAGE_LABELS } from './seo-landing/pages.mjs';

function locationBySlug(slug: string): LocationRecord {
    const location = allLocations.find((entry) => entry.slug === slug);
    if (!location) throw new Error(`${slug} missing from src/data/locations`);
    return location;
}

function locationJsonLd(location: LocationRecord, faqItems: LocationFaqItem[]) {
    const canonicalPath = `/${location.slug}`;
    return serializeGraph(
        buildLocationGraph(
            location.slug,
            canonicalPath,
            [
                { label: 'Home', href: '/' },
                { label: 'Locations', href: '/locations' },
                { label: location.shortName, href: canonicalPath },
            ],
            faqItems,
        ),
    );
}

function cityPageInit(location: LocationRecord, taglines: string[]) {
    return {
        mode: 'city',
        config: {
            city: location.shortName,
            taglines,
        },
    };
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function replaceToken(source: string, token: string, value: unknown): string {
    return source.replaceAll(`{{${token}}}`, escapeHtml(String(value ?? '')));
}

function replaceRawToken(source: string, token: string, value: string): string {
    return source.replaceAll(`{{${token}}}`, value);
}

function locationPageStatusLabel(location: LocationRecord): string {
    return location.status === 'open' ? 'Now Open' : locationDisplayStatus(location);
}

function locationPrimaryCtaAttrs(location: LocationRecord): string {
    const signupFormId = locationSignupFormId(location);
    if (signupFormId) {
        return `data-tm-klaviyo-form-trigger="${escapeHtml(signupFormId)}" data-i18n="location.signUp"`;
    }
    if (!hasTicketBooking(location)) return '';
    const checkoutUrl = String(location.rollerCheckoutUrl || location.bookingUrl || '').trim();
    return `data-tm-booking-trigger="" data-tm-booking-kind="tickets" data-tm-location="${escapeHtml(location.slug)}" data-tm-booking-url="${escapeHtml(checkoutUrl)}"`;
}

/**
 * One-line hero subtext, the same as the homepage (css/hero-subtext.css). US pages only.
 * Line 2 carries the venue's own team size (Lincoln is 2-4), so it skips the homepage i18n key.
 */
export function heroTaglineHtml(location: LocationRecord): string {
    if (location.region !== 'us') return '';
    const tagline = String(location.heroTagline || '').trim();
    if (tagline) {
        return '<div class="hero-subtext">'
            + `<p class="hero-subtext-row hero-subtext-row--tagline">${escapeHtml(tagline)}</p>`
            + '</div>';
    }
    const teamSize = locationTeamSize(location);
    return '<div class="hero-subtext">'
        + '<p class="hero-subtext-row">'
        + '<span data-i18n="home.hero.subItem2">25+ Missions</span><i class="hero-subtext-dot" aria-hidden="true"></i>'
        + `<span>Teams of ${escapeHtml(String(teamSize.min))}-${escapeHtml(String(teamSize.max))}</span></p>`
        + '</div>';
}

interface VenueReview {
    author: string;
    text: string;
}

// Real guest reviews by venue. A venue without any shows no review section.
export function reviewsSectionHtml(location: LocationRecord): string {
    const reviews: VenueReview[] = (venueReviews as Record<string, VenueReview[]>)[location.slug] ?? [];
    if (reviews.length === 0) return '';
    const cards = reviews.map((review) => `            <div class="testimonial-card">
                <div class="testimonial-rating" role="img" aria-label="5 out of 5 stars">★★★★★</div>
                <p class="testimonial-text">“${escapeHtml(review.text)}”</p>
                <div class="testimonial-author">
                    <span class="author-name">${escapeHtml(review.author)}</span>
                    <span class="author-location">${escapeHtml(location.shortName)}</span>
                </div>
            </div>
`).join('\n');
    return `    <!-- Testimonials -->
    <section class="testimonials" id="reviews">
        <div class="testimonials-scroll" role="region" tabindex="0" aria-label="Guest testimonials">
${cards}        </div>
    </section>

`;
}

function withLocationTemplateTokens(mainRaw: string, location: LocationRecord, extraSectionsHtml: string): { html: string; faqItems: LocationFaqItem[] } {
    if (!mainRaw.includes('{{')) return { html: mainRaw, faqItems: [] };

    const isBookable = hasTicketBooking(location);
    const teamSize = locationTeamSize(location);
    const primaryCta = locationCtaView(location);
    const openingLabel = location.status === 'open' ? '' : locationOpeningLabel(location);
    const openingDateText = openingLabel ? locationOpeningDateText(location) : '';
    const finalCtaTitle = isBookable ? (openingLabel ? 'BOOK AHEAD' : 'BOOK YOUR MISSION') : 'STAY CLOSE TO LAUNCH';
    const finalCtaText = isBookable
        ? openingLabel
            ? `${location.shortName} opens ${openingDateText}. Choose your date, rally your team, and get ready to play.`
            : `Tickets for ${location.shortName} are available now. Choose your date, rally your team, and get ready to play.`
        : `Reach out about ${location.shortName} and we will route your message to the right team.`;

    const pageCopy = applyLocationPageCopy(mainRaw, location, locationPageStatusLabel(location));
    let resolved = pageCopy.html;
    resolved = replaceToken(resolved, 'LOCATION_NAME', location.name);
    resolved = replaceToken(resolved, 'LOCATION_SHORT_NAME', location.shortName);
    resolved = replaceToken(resolved, 'LOCATION_SLUG', location.slug);
    resolved = replaceToken(resolved, 'TEAM_SIZE_MIN', teamSize.min);
    resolved = replaceToken(resolved, 'TEAM_SIZE_MAX', teamSize.max);
    resolved = replaceToken(resolved, 'LOCATION_PAGE_STATUS_LABEL', locationPageStatusLabel(location));
    resolved = replaceToken(resolved, 'PRIMARY_CTA_LABEL', primaryCta.label);
    // The hero's booking button reads "Tickets"; the nav says Book Now and the page-end CTA keeps its label.
    resolved = replaceToken(resolved, 'HERO_CTA_LABEL', primaryCta.label === 'Book Now' ? 'Tickets' : primaryCta.label);
    resolved = replaceToken(resolved, 'PRIMARY_CTA_HREF', primaryCta.href);
    resolved = replaceToken(resolved, 'PRIMARY_CTA_CLASS', isBookable ? 'btn-location-book' : 'btn-location-lead');
    resolved = replaceRawToken(resolved, 'PRIMARY_CTA_ATTRS', locationPrimaryCtaAttrs(location));
    resolved = replaceToken(resolved, 'FINAL_CTA_TITLE', finalCtaTitle);
    resolved = replaceToken(resolved, 'FINAL_CTA_TEXT', finalCtaText);
    resolved = replaceRawToken(resolved, 'HERO_TAGLINE_HTML', heroTaglineHtml(location));
    resolved = replaceRawToken(resolved, 'LOCATION_REVIEWS_SECTION', reviewsSectionHtml(location));
    resolved = replaceRawToken(resolved, 'LOCATION_EXTRA_SECTIONS', extraSectionsHtml);
    // The two-line subtext replaces the hero paragraph on US venue pages, as on the homepage.
    if (location.region === 'us') resolved = resolved.replace(/<p class="hero-subtitle">[\s\S]*?<\/p>\s*/, '');
    return { html: resolved, faqItems: pageCopy.faqItems };
}

function contactHref(slug: string, type = 'closure'): string {
    const params = new URLSearchParams();
    params.set('location', slug);
    params.set('type', type);
    return `/contact#${params.toString()}`;
}

function temporaryClosureStrip(location: LocationRecord): string {
    if (location.status !== 'temporarily-closed' || !location.temporaryClosure) return '';
    const closure = location.temporaryClosure;
    return `
    <section class="tm-closure-strip" aria-labelledby="tm-closure-strip-title">
        <div class="tm-closure-strip__inner">
            <p class="tm-closure-strip__eyebrow">${escapeHtml(closure.label || closure.title)}</p>
            <h2 id="tm-closure-strip-title">${escapeHtml(closure.title)}</h2>
            <p>${escapeHtml(closure.summary)}</p>
            <p>${escapeHtml(closure.detail)}</p>
            <div class="tm-closure-strip__actions">
                <a href="${escapeHtml(contactHref(location.slug))}" class="tm-closure-button tm-closure-button--primary" data-tm-no-location-scope>${escapeHtml(closure.ctaLabel)}</a>
                <a href="mailto:${escapeHtml(location.contact.email)}" class="tm-closure-button tm-closure-button--secondary">${escapeHtml(closure.contactLabel)}</a>
            </div>
        </div>
    </section>`;
}

function withTemporaryClosureStrip(mainRaw: string, location: LocationRecord): string {
    const notice = temporaryClosureStrip(location);
    if (!notice) return mainRaw;
    const firstSectionClose = mainRaw.indexOf('</section>');
    if (firstSectionClose === -1) return notice + mainRaw;
    return `${mainRaw.slice(0, firstSectionClose + '</section>'.length)}${notice}${mainRaw.slice(firstSectionClose + '</section>'.length)}`;
}

// Labels for the location subpages linked from the Groups card. Unknown pages fall back
// to the first part of their SEO title ("Creator Program | Time Mission Houston").
const LOCAL_SUBPAGE_LABELS: Record<string, string> = {
    'holiday-party': 'Holiday Parties',
    educators: 'Educators',
    creators: 'Creator Program',
    signup: 'Ticket Sign-Up',
    'things-to-do': SEO_LANDING_SUBPAGE_LABELS['things-to-do'].en,
    'kids-and-family': SEO_LANDING_SUBPAGE_LABELS['kids-and-family'].en,
    'birthday-parties': SEO_LANDING_SUBPAGE_LABELS['birthday-parties'].en,
    'bonus-offer': '$15 Bonus Offer',
    promos: 'Offers',
};

interface LocalSubpage {
    href: string;
    label: string;
    segment: string;
}

// Indexable pages under /{slug}/ on this site, e.g. /houston/holiday-party. Rules and
// legal pages are left out: they are not destinations people look for.
function localSubpages(location: LocationRecord): LocalSubpage[] {
    const prefix = `/${location.slug}/`;
    return (routes as { routes: Array<{ canonicalPath: string; sitemap?: boolean; siteProfiles?: string[] }> }).routes
        .filter((route) => (
            route.canonicalPath.startsWith(prefix)
            && route.sitemap === true
            && routeServesProfile(route, activeSiteProfile)
            && !/\/rules$/.test(route.canonicalPath)
            // The venue's own group pages are linked from the Groups card icons, not listed again.
            && !/\/groups(\/|$)/.test(route.canonicalPath.slice(prefix.length - 1))
        ))
        .map((route) => {
            const segment = route.canonicalPath.slice(prefix.length);
            const label = LOCAL_SUBPAGE_LABELS[segment] ?? getSeoForRoute(route.canonicalPath).title.split(' | ')[0];
            return { href: route.canonicalPath, label, segment };
        });
}

function withLocalSubpageLinks(mainRaw: string, location: LocationRecord): string {
    const subpages = localSubpages(location);
    if (subpages.length === 0) return mainRaw;

    // While a location runs its own holiday party page, the Holidays icon goes there
    // and the page is not listed again below.
    const holidayCard = 'href="/groups/holidays" class="groups-event-type"';
    const holidayPage = subpages.find((page) => page.segment === 'holiday-party');
    const swapHolidayCard = Boolean(holidayPage) && mainRaw.includes(holidayCard);
    const html = swapHolidayCard
        ? mainRaw.replace(holidayCard, `href="${escapeHtml(holidayPage!.href)}" class="groups-event-type"`)
        : mainRaw;
    const listed = swapHolidayCard ? subpages.filter((page) => page !== holidayPage) : subpages;
    const planningButton = html.indexOf('class="btn-start-planning"');
    const insertAt = planningButton === -1 ? -1 : html.indexOf('</a>', planningButton);
    if (listed.length === 0 || insertAt === -1) return html;

    const labelId = `local-links-${location.slug}`;
    const nav = `
            <nav class="location-local-links" aria-labelledby="${labelId}">
                <p class="location-local-links-label" id="${labelId}">At ${escapeHtml(location.name)}</p>
                <ul class="location-local-links-list">
${listed.map((page) => `                    <li><a href="${escapeHtml(page.href)}">${escapeHtml(page.label)}</a></li>`).join('\n')}
                </ul>
            </nav>`;
    const end = insertAt + '</a>'.length;
    return `${html.slice(0, end)}${nav}${html.slice(end)}`;
}

// Venues with their own group pages link the Groups card straight to them, so visitors and
// crawlers reach the local page instead of the national one.
function withLocalGroupLinks(mainRaw: string, location: LocationRecord): string {
    let html = mainRaw;
    for (const type of LOCAL_GROUP_TYPES) {
        if (!hasLocalGroupPage(location.slug, type)) continue;
        html = html.replace(
            `href="/groups/${type}" class="groups-event-type"`,
            `href="${localGroupPath(location.slug, type)}" class="groups-event-type"`,
        );
    }
    if (hasLocalGroupPage(location.slug)) {
        html = html.replace('href="/groups" class="btn-start-planning"', `href="${localGroupPath(location.slug)}" class="btn-start-planning"`);
    }
    return html;
}

// City pages show the same live Instagram grid as the homepage (js/social-feed.js fills it).
const UGC_SECTION_RE = /<section class="ugc-grid">[\s\S]*?<\/section>/;
const HOME_UGC_SECTION = (indexMainRaw.match(UGC_SECTION_RE) || [''])[0];

export function withLiveSocialFeed(html: string): string {
    if (!HOME_UGC_SECTION || !UGC_SECTION_RE.test(html)) return html;
    return html.replace(UGC_SECTION_RE, () => HOME_UGC_SECTION);
}

// Open venues share one page template. `extraSectionsHtml` adds a venue's own sections
// after the missions carousel; `mainRaw` is only for a venue that keeps its own page.
export function buildOpenLocationPage({
    slug,
    extraSectionsHtml = '',
    mainRaw = locationMainRaw,
}: {
    slug: string;
    extraSectionsHtml?: string;
    mainRaw?: string;
}) {
    const location = locationBySlug(slug);
    const canonicalPath = `/${slug}`;
    const main = withLocationTemplateTokens(withVenueMissions(mainRaw, location), location, extraSectionsHtml);
    return {
        canonicalPath,
        ld: locationJsonLd(location, main.faqItems),
        location,
        mainHtml: applyTmMediaBase(withLiveSocialFeed(withLocalGroupLinks(withLocalSubpageLinks(withTemporaryClosureStrip(main.html, location), location), location))),
        page: definePage({ canonicalPath }),
        pageInit: cityPageInit(location, locationPageTaglines(slug)),
    };
}

export function buildComingSoonLocationPage(slug: string) {
    const location = locationBySlug(slug);
    const canonicalPath = `/${slug}`;
    const isBookable = hasTicketBooking(location);
    const openingLabel = locationOpeningLabel(location);
    const openingDateText = locationOpeningDateText(location);
    const statusLabel = location.status === 'open'
        ? 'Now Open'
        : openingLabel || (isBookable ? 'Now Booking' : 'Coming Soon');
    const seo = getSeoForRoute(canonicalPath);

    return {
        canonicalPath,
        cta: locationCtaView(location),
        isBookable,
        // ComingSoonLocationPage renders the shared partial, whose FAQ block comes from the same items.
        ld: locationJsonLd(location, locationPageFaqItems(location)),
        location,
        openingDateText,
        openingLabel,
        page: definePage({ canonicalPath }),
        pageDescription: seo.description,
        pageInit: cityPageInit(location, comingSoonLocationPageTaglines(statusLabel)),
        pageTitle: seo.title,
    };
}
