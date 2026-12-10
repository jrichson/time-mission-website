import type { LocationRecord } from '../data/locations';
import {
    hasTicketBooking,
    locationDisplayStatus,
    locationOpeningLabel,
    locationTemporaryClosureLabel,
    locationShowsComingSoon,
} from './location-status';
import { upcomingLocationSpecialHours } from './location-hours';

export interface LocationContactItem {
    kind: 'phone' | 'email';
    label: string;
}

export interface LocationHoursRow {
    day: string;
    label: string;
    /** A dated holiday or one-off row; its day is free text rather than a weekday name. */
    special?: boolean;
}

export interface LocationCtaView {
    href: string;
    isBookingTrigger: boolean;
    label: string;
    i18n: string;
    signupFormId?: string;
}

export interface LocationViewModel {
    addressText: string;
    bookLabel: string;
    bookable: boolean;
    externalUrl: string;
    id: string;
    openingLabel: string;
    pageUrl: string;
    slug: string;
    signupFormId: string;
    status: LocationRecord['status'];
}

const locationDayOrder = [
    ['mon', 'Monday'],
    ['tue', 'Tuesday'],
    ['wed', 'Wednesday'],
    ['thu', 'Thursday'],
    ['fri', 'Friday'],
    ['sat', 'Saturday'],
    ['sun', 'Sunday'],
] as const;

export function locationSlug(loc: Pick<LocationRecord, 'id' | 'slug'>): string {
    return loc.slug || loc.id;
}

export function locationHref(loc: Pick<LocationRecord, 'externalUrl' | 'id' | 'pagePath' | 'slug'>): string {
    return loc.pagePath || loc.externalUrl || `/${locationSlug(loc)}`;
}

export function locationHrefIsExternal(
    loc: Pick<LocationRecord, 'externalUrl' | 'id' | 'pagePath' | 'slug'>,
): boolean {
    return /^https?:\/\//i.test(locationHref(loc));
}

export function locationAddressText(loc: Pick<LocationRecord, 'address'>, separator = ', '): string {
    const address = loc.address;
    const cityLine = [address.city, address.state].filter(Boolean).join(', ');
    const postalLine = [cityLine, address.zip].filter(Boolean).join(' ');
    return [address.line1, address.line2, postalLine, address.country].filter(Boolean).join(separator);
}

export function locationAddressLines(loc: Pick<LocationRecord, 'address'> | null | undefined): string[] {
    if (!loc) return [];
    const address = loc.address;
    const cityLine = [address.city, address.state].filter(Boolean).join(', ');
    const postalLine = [cityLine, address.zip].filter(Boolean).join(' ');
    return [address.line1, address.line2, postalLine].filter((line): line is string => Boolean(line));
}

export function locationStateBadge(loc: Pick<LocationRecord, 'address' | 'countryCode' | 'region'>): string {
    if (loc.address.state && loc.address.state.trim()) return loc.address.state;
    if (loc.region === 'europe') return loc.countryCode || '--';
    return '--';
}

export function locationStatusBadge(loc: LocationRecord): string {
    const closureLabel = locationTemporaryClosureLabel(loc);
    if (closureLabel) return closureLabel;
    if (!locationShowsComingSoon(loc)) return '';
    return locationOpeningLabel(loc) || 'Coming Soon';
}

export function locationContactItems(loc: Pick<LocationRecord, 'contact'>): LocationContactItem[] {
    const phone = String(loc.contact.phone || '').trim();
    const email = String(loc.contact.email || '').trim();
    const items: LocationContactItem[] = [];
    if (phone) items.push({ label: phone, kind: 'phone' });
    if (email) items.push({ label: email, kind: 'email' });
    return items;
}

export function locationPhoneHref(
    loc: Pick<LocationRecord, 'contact' | 'phoneE164'> | null | undefined,
): string {
    const phone = String(loc?.contact.phone || '').trim();
    if (!phone) return '';
    const e164 = String(loc?.phoneE164 || '').trim();
    return `tel:${e164 || phone.replace(/[^\d+]/g, '')}`;
}

export function locationContactHref(loc: Pick<LocationRecord, 'slug'>, type = 'updates'): string {
    const params = new URLSearchParams();
    params.set('location', loc.slug);
    params.set('type', type);
    return `/contact#${params.toString()}`;
}

export function locationSignupFormId(
    loc: Pick<LocationRecord, 'signupFormId'> | null | undefined,
): string {
    const formId = String(loc?.signupFormId || '').trim();
    return /^[a-z0-9]+$/i.test(formId) ? formId : '';
}

export function locationSignupUrl(
    loc: Pick<LocationRecord, 'signupUrl'> | null | undefined,
): string {
    const url = String(loc?.signupUrl || '').trim();
    return /^\/[a-z0-9/-]+$/.test(url) ? url : '';
}

export function locationMarket(loc: Pick<LocationRecord, 'address'>): string {
    return [loc.address.city, loc.address.state || loc.address.country].filter(Boolean).join(', ');
}

export function locationHoursRows(
    loc: Pick<LocationRecord, 'hours' | 'specialHours' | 'status' | 'timeZone'> | null | undefined,
    now = new Date(),
): LocationHoursRow[] {
    if (!loc) return [];
    if (loc.status === 'temporarily-closed') return [];
    const specialRows = upcomingLocationSpecialHours(loc, now).map((hours) => ({
        day: hours.name,
        label: hours.label,
        special: true,
    }));
    const recurringRows = locationDayOrder.flatMap(([key, day]) => {
        const label = loc.hours?.[key]?.label;
        return label ? [{ day, label }] : [];
    });
    // Regular week first, then holiday hours coming up in the next few weeks.
    return [...recurringRows, ...specialRows];
}

function locationOverlayAddressText(loc: Pick<LocationRecord, 'address'>): string {
    const cityLine = [loc.address.city, loc.address.state].filter(Boolean).join(', ');
    const postalLine = [cityLine, loc.address.zip].filter(Boolean).join(' ');
    return [loc.address.line1, loc.address.line2, postalLine].filter(Boolean).join('\n');
}

export function locationCtaView(loc: LocationRecord): LocationCtaView {
    if (loc.status === 'temporarily-closed') {
        return {
            href: locationContactHref(loc, 'closure'),
            isBookingTrigger: false,
            label: loc.temporaryClosure?.ctaLabel || 'Get Closure Updates',
            i18n: '',
        };
    }
    const externalUrl = String(loc.externalUrl || '').trim();
    if (externalUrl) {
        return {
            href: externalUrl,
            isBookingTrigger: false,
            label: loc.region === 'europe' ? 'Visit EU Site' : 'Visit Location Site',
            i18n: loc.region === 'europe' ? 'location.visitEuSite' : 'location.visitLocationSite',
        };
    }
    const signupFormId = locationSignupFormId(loc);
    if (signupFormId) {
        return {
            href: '#',
            isBookingTrigger: false,
            label: 'Sign Up',
            i18n: 'location.signUp',
            signupFormId,
        };
    }
    const signupUrl = locationSignupUrl(loc);
    if (signupUrl) {
        // Coming-soon venues with no tickets yet get opening-news sign-up, not ticket sign-up.
        const openingNewsOnly = loc.status === 'coming-soon' && !hasTicketBooking(loc);
        return {
            href: signupUrl,
            isBookingTrigger: false,
            label: openingNewsOnly ? 'Sign Up' : 'Ticket Sign-Up',
            i18n: openingNewsOnly ? 'location.signUp' : 'location.ticketSignUp',
        };
    }
    const isBookable = hasTicketBooking(loc);
    if (isBookable) {
        return {
            href: '#',
            isBookingTrigger: true,
            label: 'Book Now',
            i18n: 'nav.bookNow',
        };
    }
    return {
        href: locationContactHref(loc),
        isBookingTrigger: false,
        label: 'Contact Us',
        i18n: '',
    };
}

export function locationViewModel(loc: LocationRecord): LocationViewModel {
    const bookable = hasTicketBooking(loc);
    const externalUrl = String(loc.externalUrl || '').trim();
    const signupFormId = externalUrl ? '' : locationSignupFormId(loc);
    const externalSiteLabel = loc.region === 'europe' ? 'Visit EU Site' : 'Visit Location Site';
    const comingSoon = loc.status === 'coming-soon';
    const temporarilyClosed = loc.status === 'temporarily-closed';

    return {
        addressText: locationOverlayAddressText(loc),
        bookLabel: temporarilyClosed
            ? loc.temporaryClosure?.ctaLabel || 'Get Closure Updates'
            : externalUrl
            ? externalSiteLabel
            : signupFormId
            ? 'Sign Up'
            : locationSignupUrl(loc)
            ? (comingSoon && !bookable ? 'Sign Up' : 'Ticket Sign-Up')
            : (bookable || !comingSoon ? 'Book Now' : 'Contact Us'),
        bookable,
        externalUrl,
        id: loc.id || locationSlug(loc),
        openingLabel: locationOpeningLabel(loc),
        pageUrl: locationHref(loc),
        slug: locationSlug(loc),
        signupFormId,
        status: loc.status,
    };
}

export function locationHeadlineStatus(loc: LocationRecord): string {
    return locationDisplayStatus(loc);
}
