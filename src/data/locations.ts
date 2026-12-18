import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import fallbackLocationsJson from '../../data/locations.json';
import groupTypesConfig from '../../config/group-types.cjs';
import {
    activeSiteProfile,
    locationsDocumentProfileState,
    profileLocationsDocument,
} from '../lib/site-profile';

export type GroupTypeId = keyof typeof groupTypesConfig.GROUP_TYPES;

export interface LocationDayHours {
    open?: string;
    close?: string;
    label: string;
}

export interface LocationSpecialHours extends LocationDayHours {
    date: string;
    name: string;
}

export interface LocationRecord {
    id: string;
    slug: string;
    name: string;
    shortName: string;
    venueName: string | null;
    /** Verified, venue-specific visitor facts. Only venues with this record get local group pages. */
    localFacts?: {
        area: string;
        summary: string;
        items: Array<{ label: string; text: string }>;
        /** Places the venue draws guests from, for schema.org areaServed. */
        areaServed?: string[];
        /** The mall or complex the venue is inside, for schema.org containedInPlace. */
        containedIn?: string;
        /** Public rating line. Re-check the source and update ratingCheckedOn when editing. */
        rating?: string;
        ratingCheckedOn?: string;
    };
    /** The mall or complex the venue is inside, for schema.org containedInPlace. Use this when the venue has no localFacts record. */
    containedIn?: string;
    /** Places the venue draws guests from (CMS local facts), for schema.org areaServed. */
    areaServed?: string[];
    /**
     * Visitor facts from the CMS local-facts collection (or derived from localFacts when the
     * CMS can't be read): English text per fact, plus optional translations by locale.
     */
    venueFacts?: {
        facts: Partial<
            Record<'where' | 'parking' | 'transit' | 'goodFor' | 'localTip' | 'largestGroup' | 'foodAndCake' | 'eventSpace', string>
        >;
        translations?: Partial<Record<string, Partial<Record<string, string>>>>;
    };
    /** The mall, centre or neighbourhood people know the venue by. Used in the AI files. */
    landmark?: string;
    /** The venue page's H1 text. Without it the page keeps the partial's default H1. */
    pageH1?: string;
    /** The local paragraph that opens the venue page, 40 to 60 words. */
    pageIntro?: string;
    /** When the venue first opened: YYYY-MM-DD, or YYYY-MM when only the month is known. Shown on the About page. */
    openedOn?: string;
    /** The name the venue opened under, when it opened as something other than Time Mission. */
    openedAsName?: string;
    /** The venue's Google Business Profile, for schema.org sameAs. */
    googleMapsUrl?: string;
    region: string;
    status: 'open' | 'coming-soon' | 'temporarily-closed';
    temporaryClosure?: {
        label: string;
        title: string;
        summary: string;
        detail: string;
        ctaLabel: string;
        contactLabel: string;
    };
    address: {
        line1: string;
        line2?: string;
        city: string;
        state: string;
        zip: string;
        country: string;
    };
    geo?: {
        latitude: number;
        longitude: number;
    } | null;
    contact: {
        phone: string;
        email: string;
    };
    hours: Record<string, LocationDayHours>;
    specialHours?: LocationSpecialHours[];
    teamSize?: {
        min: number;
        max: number;
    };
    /** Optional hero line under STEP INTO THE MISSION; replaces the missions/team-size line. US pages only. */
    heroTagline?: string;
    bookingUrl: string;
    signupFormId?: string;
    signupUrl?: string;
    donationUrl?: string;
    externalUrl?: string;
    counterpartUrl?: string;
    pagePath?: string;
    rollerCheckoutUrl?: string;
    groupCheckoutUrl?: string;
    groupCheckoutUrls?: Partial<Record<GroupTypeId, string>>;
    groupInquiryLabels?: Partial<Record<GroupTypeId, string>>;
    bookingProvider?: 'roller' | 'briq' | 'clubspeed' | 'experience-factory';
    briqWidgetDomain?: string;
    briqWidget?: {
        domain: string;
        color1Base: string;
        color1Contrast: string;
        color2Base: string;
        color2Contrast: string;
        priceDisplay: string;
        buttonText: string;
    };
    groupFormUrls?: Record<string, string>;
    groupFormPresentation?: 'iframe';
    navLabel: string;
    mapUrl: string;
    faqs: unknown[];
    ticker: string;
    /** Optional link at the end of the ticker (e.g. Book Now). */
    tickerLinkUrl?: string;
    tickerLinkLabel?: string;
    giftCardUrl: string;
    waiverUrl?: string;
    countryCode: string | null;
    locale: string | null;
    timeZone: string | null;
    currency: string | null;
    phoneE164: string | null;
    hreflang: Array<{ lang: string; url: string }> | null;
    localBusinessSchemaEligible: boolean;
    alternateName?: string;
    openingDate?: string;
    openingLabel?: string;
    hiddenMissionIds?: string[];
}

export interface LocationsDocument {
    locations: LocationRecord[];
    siteProfile?: 'us' | 'eu';
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function resolvedLocationsPath(): string {
    const configuredPath = typeof process !== 'undefined' ? process.env.TM_RESOLVED_LOCATIONS_PATH : '';
    const cleanedPath = typeof configuredPath === 'string' ? configuredPath.trim() : '';
    if (!cleanedPath) return '';

    return path.isAbsolute(cleanedPath) ? cleanedPath : path.resolve(repoRoot, cleanedPath);
}

const locationDataPath = resolvedLocationsPath();

interface LoadedLocationsDocument {
    alreadyProfiled: boolean;
    document: LocationsDocument;
}

function readLocationsDocument(): LoadedLocationsDocument {
    if (!locationDataPath) {
        return {
            alreadyProfiled: false,
            document: fallbackLocationsJson as LocationsDocument,
        };
    }

    try {
        const parsed = JSON.parse(fs.readFileSync(locationDataPath, 'utf8')) as LocationsDocument;
        if (Array.isArray(parsed?.locations)) {
            const profileState = locationsDocumentProfileState(parsed, activeSiteProfile);
            if (profileState !== 'mismatched') {
                return {
                    alreadyProfiled: profileState === 'profiled',
                    document: parsed,
                };
            }
            console.warn(
                `[locations] resolved location data is for ${parsed.siteProfile}; using ${activeSiteProfile.id} code-owned fallback`,
            );
        }
    } catch (err) {
        console.warn(
            '[locations] failed to read resolved location data; using code-owned fallback:',
            err instanceof Error ? err.message : err,
        );
    }

    return {
        alreadyProfiled: false,
        document: fallbackLocationsJson as LocationsDocument,
    };
}

const sourceLocations = readLocationsDocument();
export const locationsDocument = profileLocationsDocument(sourceLocations.document, {
    alreadyProfiled: sourceLocations.alreadyProfiled,
    profile: activeSiteProfile,
}) as LocationsDocument;
export const allLocations = locationsDocument.locations;
