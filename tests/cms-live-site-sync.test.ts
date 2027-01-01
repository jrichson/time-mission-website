import { LEADERBOARD_DESCRIPTION_SNAPSHOT } from '../cms/migration-data/20261106_leaderboard_description_snapshot';
import { LEADERBOARD_PAGE_SNAPSHOT } from '../cms/migration-data/20261025_leaderboard_page_snapshot';
import { DALLAS_GROUP_FORM_SNAPSHOT } from '../cms/migration-data/20261104_dallas_group_form_snapshot';
import { NASHVILLE_GROUP_FORM_SNAPSHOT } from '../cms/migration-data/20261219_nashville_group_form_snapshot';
import { GROUP_FORM_NEW_TYPES_SNAPSHOT } from '../cms/migration-data/20261220_group_form_new_types_snapshot';
import { DALLAS_SIGNUP_RETIREMENT_SNAPSHOT } from '../cms/migration-data/20261104_dallas_signup_retirement_snapshot';
import { SEO_LANDING_PAGES_SNAPSHOT } from '../cms/migration-data/20261209_seo_landing_pages_snapshot';
import { LOCATION_OFFER_PAGES_SNAPSHOT } from '../cms/migration-data/20261210_location_offer_pages_snapshot';
import { EINDHOVEN_DIRECT_CHECKOUT_SNAPSHOT } from '../cms/migration-data/20261010_eindhoven_direct_checkout_snapshot';
import { EINDHOVEN_NOW_OPEN_SNAPSHOT } from '../cms/migration-data/20261016_eindhoven_now_open_snapshot';
import { EDISON_HOURS_SNAPSHOT } from '../cms/migration-data/20261019_edison_hours_snapshot';
import { BRUSSELS_HOURS_SNAPSHOT } from '../cms/migration-data/20261123_brussels_hours_snapshot';
import { HOLIDAY_HOURS_VA_IL_SNAPSHOT } from '../cms/migration-data/20261126_holiday_hours_va_il_snapshot';
import { JANUARY_HOLIDAY_HOURS_REMOVED } from '../cms/migration-data/20270101_january_holiday_hours_snapshot';
import { ACTIVE_MISSIONS_SNAPSHOT } from '../cms/migration-data/20270102_active_missions_snapshot';
import { EU_HOLIDAY_HOURS_SNAPSHOT } from '../cms/migration-data/20261224_eu_holiday_hours_snapshot';
import { EINDHOVEN_NEW_YEAR_HOURS_SNAPSHOT } from '../cms/migration-data/20261231_eindhoven_new_year_hours_snapshot';
import { DALLAS_SIGNUP_PAGE_SNAPSHOT } from '../cms/migration-data/20261016_dallas_signup_page_snapshot';
import { NASHVILLE_SIGNUP_PAGE_SNAPSHOT } from '../cms/migration-data/20261110_nashville_signup_page_snapshot';
import { MANASSAS_GROUP_PAGES_SNAPSHOT } from '../cms/migration-data/20261113_manassas_group_pages_snapshot';
import { CREATOR_PAGES_SNAPSHOT } from '../cms/migration-data/20261021_creator_pages_snapshot';
import { STAFF_SIGNUP_PAGES_SNAPSHOT } from '../cms/migration-data/20261125_staff_signup_pages_snapshot';
import { HOLIDAY_PARTY_PAGES_SNAPSHOT } from '../cms/migration-data/20261022_holiday_party_pages_snapshot';
import { HOLIDAY_PARTY_OFFER_ENDED_SNAPSHOT } from '../cms/migration-data/20261230_holiday_party_offer_ended_snapshot';
import {
    BRUSSELS_LATE_NIGHT_SPECIAL_PAGE_SNAPSHOT,
    BRUSSELS_LATE_NIGHT_TICKER_SNAPSHOT,
} from '../cms/migration-data/20261022_brussels_late_night_special_snapshot';
import { ANTWERP_TICKER_SNAPSHOT } from '../cms/migration-data/20261007_antwerp_ticker_snapshot';
import { DALLAS_NOW_OPEN_SNAPSHOT } from '../cms/migration-data/20261113_dallas_now_open_snapshot';
import { DALLAS_SUITE_210_SNAPSHOT } from '../cms/migration-data/20261130_dallas_suite_210_snapshot';
import { LOCATION_LANDMARK_TITLES_SNAPSHOT } from '../cms/migration-data/20261201_location_landmark_titles_snapshot';
import { SHORTER_VENUE_TITLES_SNAPSHOT } from '../cms/migration-data/20261211_shorter_venue_titles_snapshot';
import { BONUS_OFFER_ENDED_HUB_PAGES } from '../cms/migration-data/20270103_bonus_offer_ended_snapshot';
import { SEARCH_SNIPPET_LENGTHS_SNAPSHOT } from '../cms/migration-data/20261229_search_snippet_lengths_snapshot';
import { SCOTTSDALE_LOCATION_SNAPSHOT, SCOTTSDALE_PAGE_SNAPSHOT } from '../cms/migration-data/20261001_scottsdale_snapshot';
import { EINDHOVEN_CHECKOUT_SNAPSHOT } from '../cms/migration-data/20260925_eindhoven_checkout_snapshot';
import { EDISON_NOW_OPEN_SNAPSHOT } from '../cms/migration-data/20260918_edison_now_open_snapshot';
import { EDISON_BOOKING_SNAPSHOT } from '../cms/migration-data/20260918_edison_booking_snapshot';
import { NASHVILLE_WAIVER_SNAPSHOT } from '../cms/migration-data/20261212_nashville_waiver_snapshot';
import { DALLAS_BOOKING_DOMAIN_SNAPSHOT } from '../cms/migration-data/20261213_dallas_booking_domain_snapshot';
import { DALLAS_GIFT_CARDS_SNAPSHOT } from '../cms/migration-data/20261218_dallas_gift_cards_snapshot';
import { NASHVILLE_BOOKING_SNAPSHOT } from '../cms/migration-data/20261215_nashville_booking_snapshot';
import { NASHVILLE_GRAND_OPENING_PAGE_SNAPSHOT } from '../cms/migration-data/20261216_nashville_grand_opening_snapshot';
import { NASHVILLE_NOW_OPEN_SNAPSHOT } from '../cms/migration-data/20261222_nashville_now_open_snapshot';

// Opening offers made by scripts/new-opening-offer.mjs, picked up without editing this test.
type OpeningOfferSnapshot = {
    OPENING_OFFER_PAGE_SNAPSHOT: readonly { path: string; title: string; metaTitle: string; metaDescription: string; robots: string; ogImage: string; twitterImage: string }[];
    OPENING_OFFER_TICKER_SNAPSHOT: { slug: string; ticker: string } | null;
};
const OPENING_OFFER_SNAPSHOTS = Object.values(
    import.meta.glob<OpeningOfferSnapshot>('../cms/migration-data/*_opening_offer_snapshot.ts', { eager: true }),
);
const OPENING_OFFER_TICKERS = new Map(
    OPENING_OFFER_SNAPSHOTS
        .map((snapshot) => snapshot.OPENING_OFFER_TICKER_SNAPSHOT)
        .filter((ticker): ticker is { slug: string; ticker: string } => Boolean(ticker))
        .map((ticker) => [ticker.slug, ticker.ticker]),
);
import { NASHVILLE_EDUCATORS_DEADLINE_PAGE_SNAPSHOT } from '../cms/migration-data/20260916_nashville_educators_deadline_snapshot';
import { DALLAS_EDUCATORS_OPENING_PAGE_SNAPSHOT } from '../cms/migration-data/20260916_dallas_educators_opening_snapshot';
import { NASHVILLE_EDUCATORS_OPENING_PAGE_SNAPSHOT } from '../cms/migration-data/20260916_nashville_educators_opening_snapshot';
import { NASHVILLE_EDUCATORS_NO_DATES_SNAPSHOT } from '../cms/migration-data/20261226_nashville_educators_no_dates_snapshot';
import { EDUCATORS_PAGE_SNAPSHOT } from '../cms/migration-data/20260916_educators_pages_snapshot';
import { EINDHOVEN_GROUP_FORM_SNAPSHOT } from '../cms/migration-data/20260914_eindhoven_group_form_snapshot';
import { EINDHOVEN_SIGNUP_PAGE_SNAPSHOT, REMOVED_TICKER_LOCATIONS } from '../cms/migration-data/20260908_admin_promotion_updates_snapshot';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
    LIVE_SITE_LOCATION_SNAPSHOT,
    LIVE_SITE_PAGE_SNAPSHOT,
    LIVE_SITE_SYNC_SOURCE,
} from '../cms/migration-data/20260730_live_site_snapshot';
import { EU_LOCATION_OPERATIONAL_SNAPSHOT } from '../cms/migration-data/20260731_eu_location_operational_snapshot';
import { PHILADELPHIA_NOW_OPEN_SNAPSHOT } from '../cms/migration-data/20260807_philadelphia_now_open_snapshot';
import { HOUSTON_PHILADELPHIA_JOTFORM_ROUTES_SNAPSHOT } from '../cms/migration-data/20260810_houston_philadelphia_jotform_routes_snapshot';
import { HOUSTON_BACK_TO_SCHOOL_PAGE_SNAPSHOT } from '../cms/migration-data/20260811_houston_back_to_school_pages_snapshot';
import { PRESS_SEO_SNAPSHOT } from '../cms/migration-data/20260819_press_seo_snapshot';
import { EINDHOVEN_ADDRESS_CORRECTION_SNAPSHOT } from '../cms/migration-data/20260817_eindhoven_address_correction_snapshot';
import { PHILADELPHIA_EDUCATORS_PAGE_SNAPSHOT } from '../cms/migration-data/20260820_philadelphia_educators_page_snapshot';
import { TM_OPS_EDUCATORS_PAGE_SNAPSHOT } from '../cms/migration-data/20260820_tm_ops_educators_pages_snapshot';
import { HOUSTON_PHILADELPHIA_HOURS_SNAPSHOT } from '../cms/migration-data/20260821_houston_philadelphia_hours_snapshot';
import { BRUSSELS_OPERATIONAL_DETAILS_SNAPSHOT } from '../cms/migration-data/20260831_brussels_operational_details_snapshot';
import { BRUSSELS_DIRECT_CHECKOUT_SNAPSHOT } from '../cms/migration-data/20261225_brussels_direct_checkout_snapshot';
import { BRUSSELS_BACK_TO_SCHOOL_PAGE_SNAPSHOT } from '../cms/migration-data/20260902_brussels_back_to_school_sale_snapshot';
import { MOUNT_PROSPECT_ORLAND_PARK_NOON_HOURS_SNAPSHOT } from '../cms/migration-data/20260907_mount_prospect_orland_park_noon_hours_snapshot';
import { US_SCHOOL_NIGHT_PAGE_SNAPSHOT } from '../cms/migration-data/20260908_school_night_promotions_snapshot';
import { EDUCATORS_DECEMBER_EXTENSION_PAGE_SNAPSHOT } from '../cms/migration-data/20260930_educators_december_extension_snapshot';
import { HOME_LINK_PREVIEW_PAGE_SNAPSHOT } from '../cms/migration-data/20261023_home_link_preview_snapshot';
import { LOCATION_SEARCH_TITLES_PAGE_SNAPSHOT } from '../cms/migration-data/20261024_location_search_titles_snapshot';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readJson(relativePath: string): unknown {
    return JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));
}

// CMS rows store a closed day's open/close as null; data/locations.json omits them.
function withoutNullFields(row: Record<string, unknown>) {
    return Object.fromEntries(Object.entries(row).filter(([, value]) => value != null));
}

function withoutNullHourFields(hours: Record<string, Record<string, unknown>>) {
    return Object.fromEntries(Object.entries(hours).map(([day, row]) => [day, withoutNullFields(row)]));
}

describe('live-site-to-CMS sync snapshot', () => {
    it('captures every CMS-backed location value from the authoritative public source', () => {
        const locationDocument = readJson('data/locations.json') as {
            locations: Array<Record<string, any>>;
        };
        const expected = locationDocument.locations.map((location) => ({
            slug: location.slug,
            title: location.name,
            ticker: location.ticker,
            address: {
                line1: location.address?.line1 ?? null,
                line2: location.address?.line2 ?? null,
                city: location.address?.city ?? '',
                state: location.address?.state ?? null,
                zip: location.address?.zip ?? null,
                country: location.address?.country ?? '',
            },
            hours: location.hours ?? {},
            ...(Array.isArray(location.specialHours) ? { specialHours: location.specialHours } : {}),
            externalLinks: {
                externalUrl: location.externalUrl ?? null,
                bookingUrl: location.bookingUrl ?? null,
                rollerCheckoutUrl: location.rollerCheckoutUrl ?? null,
                giftCardUrl: location.giftCardUrl ?? null,
                waiverUrl: location.waiverUrl ?? null,
            },
            groupFormUrls: location.groupFormUrls ?? {},
            hiddenMissionIds: location.hiddenMissionIds ?? [],
        }));

        const operationalPatches = new Map(
            EU_LOCATION_OPERATIONAL_SNAPSHOT.map((location) => [location.slug, location]),
        );
        const groupFormPatches = new Map(
            [...HOUSTON_PHILADELPHIA_JOTFORM_ROUTES_SNAPSHOT, DALLAS_GROUP_FORM_SNAPSHOT, NASHVILLE_GROUP_FORM_SNAPSHOT].map((location) => [location.slug, {
                groupFormUrls: location.groupFormUrls,
            }]),
        );
        const hoursPatches = new Map(
            HOUSTON_PHILADELPHIA_HOURS_SNAPSHOT.locations.map((location) => [
                location.slug,
                HOUSTON_PHILADELPHIA_HOURS_SNAPSHOT.weekdayHours,
            ]),
        );
        const noonHoursPatches = new Map(
            MOUNT_PROSPECT_ORLAND_PARK_NOON_HOURS_SNAPSHOT.locations.map((locationSlug) => [
                locationSlug,
                MOUNT_PROSPECT_ORLAND_PARK_NOON_HOURS_SNAPSHOT.weekdayHours,
            ]),
        );
        const effectiveSnapshot = [...LIVE_SITE_LOCATION_SNAPSHOT, SCOTTSDALE_LOCATION_SNAPSHOT].map((location) => {
            const patch = operationalPatches.get(location.slug);
            const operationalLocation = patch ? {
                ...location,
                hours: patch.hours,
                externalLinks: {
                    ...location.externalLinks,
                    ...('externalLinks' in patch ? patch.externalLinks : {}),
                },
            } : location;
            const currentLocation = location.slug === PHILADELPHIA_NOW_OPEN_SNAPSHOT.location.slug
                ? { ...operationalLocation, ticker: PHILADELPHIA_NOW_OPEN_SNAPSHOT.location.ticker }
                : location.slug === EINDHOVEN_NOW_OPEN_SNAPSHOT.slug
                ? { ...operationalLocation, ticker: EINDHOVEN_NOW_OPEN_SNAPSHOT.ticker }
                : location.slug === ANTWERP_TICKER_SNAPSHOT.slug
                ? { ...operationalLocation, ticker: ANTWERP_TICKER_SNAPSHOT.ticker }
                : location.slug === BRUSSELS_LATE_NIGHT_TICKER_SNAPSHOT.slug
                ? { ...operationalLocation, ticker: BRUSSELS_LATE_NIGHT_TICKER_SNAPSHOT.ticker }
                : location.slug === DALLAS_NOW_OPEN_SNAPSHOT.slug
                ? { ...operationalLocation, ticker: DALLAS_NOW_OPEN_SNAPSHOT.ticker }
                : location.slug === NASHVILLE_NOW_OPEN_SNAPSHOT.slug
                // Nashville's opening hours reached the CMS through the Yext hours sync, not a migration.
                ? { ...operationalLocation, ticker: NASHVILLE_NOW_OPEN_SNAPSHOT.ticker, hours: NASHVILLE_NOW_OPEN_SNAPSHOT.hours }
                : OPENING_OFFER_TICKERS.has(location.slug)
                ? { ...operationalLocation, ticker: OPENING_OFFER_TICKERS.get(location.slug)! }
                : REMOVED_TICKER_LOCATIONS.some((slug) => slug === location.slug)
                ? { ...operationalLocation, ticker: '' }
                : operationalLocation;
            const hoursPatch = hoursPatches.get(location.slug);
            const currentHoursLocation = hoursPatch
                ? {
                    ...currentLocation,
                    hours: { ...currentLocation.hours, ...hoursPatch },
                    specialHours: [HOUSTON_PHILADELPHIA_HOURS_SNAPSHOT.specialHours],
                }
                : currentLocation;
            const noonHoursPatch = noonHoursPatches.get(location.slug);
            const currentNoonHoursLocation = noonHoursPatch
                ? {
                    ...currentHoursLocation,
                    hours: { ...currentHoursLocation.hours, ...noonHoursPatch },
                }
                : currentHoursLocation;
            const holidayHoursLocation = HOLIDAY_HOURS_VA_IL_SNAPSHOT.locations.some((slug) => slug === location.slug)
                ? {
                    ...currentNoonHoursLocation,
                    specialHours: HOLIDAY_HOURS_VA_IL_SNAPSHOT.specialHours
                        .filter((row) => !JANUARY_HOLIDAY_HOURS_REMOVED[location.slug]?.includes(row.date))
                        .map(withoutNullFields),
                }
                : currentNoonHoursLocation;
            const euHolidayHours = (EU_HOLIDAY_HOURS_SNAPSHOT.venues as Record<string, readonly Record<string, unknown>[]>)[location.slug];
            const { newYearsEve } = EINDHOVEN_NEW_YEAR_HOURS_SNAPSHOT;
            const euHolidayHoursLocation = euHolidayHours
                ? {
                    ...holidayHoursLocation,
                    specialHours: euHolidayHours.map((row) => withoutNullFields(
                        location.slug === EINDHOVEN_NEW_YEAR_HOURS_SNAPSHOT.slug && row.date === newYearsEve.date
                            ? { ...row, ...newYearsEve }
                            : row,
                    )),
                }
                : holidayHoursLocation;
            const addressCorrectedLocation = location.slug === EINDHOVEN_ADDRESS_CORRECTION_SNAPSHOT.location.slug
                ? {
                    ...euHolidayHoursLocation,
                    address: {
                        ...euHolidayHoursLocation.address,
                        zip: EINDHOVEN_ADDRESS_CORRECTION_SNAPSHOT.location.zip,
                    },
                }
                : euHolidayHoursLocation;
            const groupFormPatch = location.slug === EINDHOVEN_GROUP_FORM_SNAPSHOT.slug
                ? EINDHOVEN_GROUP_FORM_SNAPSHOT
                : groupFormPatches.get(location.slug);
            const patchedGroupFormLocation = groupFormPatch
                ? { ...addressCorrectedLocation, groupFormUrls: groupFormPatch.groupFormUrls }
                : addressCorrectedLocation;
            const newTypeUrls = GROUP_FORM_NEW_TYPES_SNAPSHOT.groupFormUrls
                .find((entry) => entry.slug === location.slug)?.urls;
            const groupFormLocation = newTypeUrls
                ? {
                    ...patchedGroupFormLocation,
                    groupFormUrls: { ...patchedGroupFormLocation.groupFormUrls, ...newTypeUrls },
                }
                : patchedGroupFormLocation;
            // The blank published CMS gift-card field inherits the code-owned URL.
            if (location.slug === 'philadelphia') {
                return { ...groupFormLocation, externalLinks: { ...groupFormLocation.externalLinks, giftCardUrl: 'https://book.philadelphia.timemission.com/giftcards/en-us/products' } };
            }
            if (location.slug === DALLAS_SIGNUP_RETIREMENT_SNAPSHOT.slug) {
                return {
                    ...groupFormLocation,
                    hours: DALLAS_NOW_OPEN_SNAPSHOT.hours,
                    address: {
                        ...groupFormLocation.address,
                        line1: DALLAS_NOW_OPEN_SNAPSHOT.addressLine1,
                        line2: DALLAS_SUITE_210_SNAPSHOT.addressLine2,
                    },
                    externalLinks: {
                        ...groupFormLocation.externalLinks,
                        bookingUrl: DALLAS_BOOKING_DOMAIN_SNAPSHOT.bookingUrl,
                        rollerCheckoutUrl: DALLAS_BOOKING_DOMAIN_SNAPSHOT.rollerCheckoutUrl,
                        giftCardUrl: DALLAS_GIFT_CARDS_SNAPSHOT.giftCardUrl,
                    },
                };
            }
            if (location.slug === EINDHOVEN_CHECKOUT_SNAPSHOT.slug) {
                return {
                    ...groupFormLocation,
                    hours: EINDHOVEN_NOW_OPEN_SNAPSHOT.hours,
                    externalLinks: {
                        ...groupFormLocation.externalLinks,
                        bookingUrl: EINDHOVEN_DIRECT_CHECKOUT_SNAPSHOT.bookingUrl,
                        rollerCheckoutUrl: null,
                    },
                };
            }
            if (location.slug === NASHVILLE_WAIVER_SNAPSHOT.slug) {
                return {
                    ...groupFormLocation,
                    externalLinks: {
                        ...groupFormLocation.externalLinks,
                        waiverUrl: NASHVILLE_WAIVER_SNAPSHOT.waiverUrl,
                        bookingUrl: NASHVILLE_BOOKING_SNAPSHOT.bookingUrl,
                        rollerCheckoutUrl: NASHVILLE_BOOKING_SNAPSHOT.rollerCheckoutUrl,
                    },
                };
            }
            if (location.slug === EDISON_BOOKING_SNAPSHOT.slug) {
                return {
                    ...groupFormLocation,
                    ticker: EDISON_NOW_OPEN_SNAPSHOT.ticker,
                    hours: EDISON_HOURS_SNAPSHOT.hours,
                    externalLinks: {
                        ...groupFormLocation.externalLinks,
                        externalUrl: EDISON_BOOKING_SNAPSHOT.externalUrl,
                        bookingUrl: EDISON_NOW_OPEN_SNAPSHOT.bookingUrl,
                    },
                };
            }
            return location.slug === BRUSSELS_OPERATIONAL_DETAILS_SNAPSHOT.slug
                ? {
                    ...groupFormLocation,
                    hours: withoutNullHourFields(BRUSSELS_HOURS_SNAPSHOT.hours),
                    groupFormUrls: BRUSSELS_OPERATIONAL_DETAILS_SNAPSHOT.groupFormUrls,
                    externalLinks: {
                        ...groupFormLocation.externalLinks,
                        bookingUrl: BRUSSELS_DIRECT_CHECKOUT_SNAPSHOT.bookingUrl,
                        rollerCheckoutUrl: null,
                    },
                }
                : groupFormLocation;
        }).map((location) => ({
            ...location,
            hiddenMissionIds: (ACTIVE_MISSIONS_SNAPSHOT.hidden as Record<string, readonly string[]>)[location.slug]
                ?? location.hiddenMissionIds,
        }));

        expect(LIVE_SITE_SYNC_SOURCE.commit).toBe('6cbae6adde40555535a271155b6c59d4f80db56c');
        expect(effectiveSnapshot).toEqual(expected);
    });

    it('captures every code-owned SEO route for the CMS site-page collection', () => {
        const routes = readJson('src/data/site/seo-routes.json') as Record<
            string,
            {
                description: string;
                ogImage: string;
                title: string;
                twitterImage?: string;
            }
        >;
        const expected = Object.entries(routes).map(([routePath, seo]) => ({
            path: routePath,
            title: seo.title,
            metaTitle: seo.title,
            metaDescription: seo.description,
            robots:
                routePath === '/404' || routePath === '/contact-thank-you'
                    || STAFF_SIGNUP_PAGES_SNAPSHOT.some((page) => page.path === routePath)
                    || routePath === NASHVILLE_BOOKING_SNAPSHOT.signupPage.path
                    ? 'noindex,follow'
                    : 'index,follow',
            ogImage: seo.ogImage,
            twitterImage: seo.twitterImage ?? seo.ogImage,
        }));

        const pageSnapshotByPath = new Map(
            [
                ...LIVE_SITE_PAGE_SNAPSHOT,
                SCOTTSDALE_PAGE_SNAPSHOT,
                EDISON_NOW_OPEN_SNAPSHOT.page,
                ...HOUSTON_BACK_TO_SCHOOL_PAGE_SNAPSHOT,
                PHILADELPHIA_EDUCATORS_PAGE_SNAPSHOT,
                ...TM_OPS_EDUCATORS_PAGE_SNAPSHOT,
                ...EDUCATORS_PAGE_SNAPSHOT,
                NASHVILLE_EDUCATORS_OPENING_PAGE_SNAPSHOT,
                {
                    ...NASHVILLE_EDUCATORS_DEADLINE_PAGE_SNAPSHOT,
                    title: NASHVILLE_EDUCATORS_NO_DATES_SNAPSHOT.title,
                    metaTitle: NASHVILLE_EDUCATORS_NO_DATES_SNAPSHOT.title,
                    metaDescription: NASHVILLE_EDUCATORS_NO_DATES_SNAPSHOT.metaDescription,
                },
                DALLAS_EDUCATORS_OPENING_PAGE_SNAPSHOT,
                DALLAS_SIGNUP_PAGE_SNAPSHOT,
                NASHVILLE_SIGNUP_PAGE_SNAPSHOT,
                ...CREATOR_PAGES_SNAPSHOT,
                ...STAFF_SIGNUP_PAGES_SNAPSHOT,
                ...HOLIDAY_PARTY_PAGES_SNAPSHOT.map((page) => ({
                    ...page,
                    metaDescription: HOLIDAY_PARTY_OFFER_ENDED_SNAPSHOT.find((ended) => ended.path === page.path)!.description,
                })),
                ...NASHVILLE_GRAND_OPENING_PAGE_SNAPSHOT,
                ...OPENING_OFFER_SNAPSHOTS.flatMap((snapshot) => snapshot.OPENING_OFFER_PAGE_SNAPSHOT),
                ...MANASSAS_GROUP_PAGES_SNAPSHOT,
                ...BRUSSELS_LATE_NIGHT_SPECIAL_PAGE_SNAPSHOT,
                ...BRUSSELS_BACK_TO_SCHOOL_PAGE_SNAPSHOT,
                ...US_SCHOOL_NIGHT_PAGE_SNAPSHOT,
                EINDHOVEN_SIGNUP_PAGE_SNAPSHOT,
                HOME_LINK_PREVIEW_PAGE_SNAPSHOT,
                ...LOCATION_SEARCH_TITLES_PAGE_SNAPSHOT,
                LEADERBOARD_PAGE_SNAPSHOT,
                LEADERBOARD_DESCRIPTION_SNAPSHOT,
                DALLAS_NOW_OPEN_SNAPSHOT.page,
                NASHVILLE_NOW_OPEN_SNAPSHOT.page,
                DALLAS_NOW_OPEN_SNAPSHOT.educatorsPage,
                ...SEO_LANDING_PAGES_SNAPSHOT,
                ...LOCATION_OFFER_PAGES_SNAPSHOT.map((page) => {
                    const hub = BONUS_OFFER_ENDED_HUB_PAGES.find((ended) => ended.path === page.path);
                    return hub ? { ...page, metaDescription: hub.description } : page;
                }),
                ...GROUP_FORM_NEW_TYPES_SNAPSHOT.pages,
                GROUP_FORM_NEW_TYPES_SNAPSHOT.corporatePage,
            ]
                .map((page) => [page.path, page]),
        );
        const pressSeoByPath = new Map(PRESS_SEO_SNAPSHOT.map((page) => [page.path, page]));
        const educatorExtensionByPath = new Map(EDUCATORS_DECEMBER_EXTENSION_PAGE_SNAPSHOT.map((page) => [page.path, page]));
        const landmarkTitleByPath = new Map<string, string>(
            [...LOCATION_LANDMARK_TITLES_SNAPSHOT, ...SHORTER_VENUE_TITLES_SNAPSHOT].map((page) => [page.path, page.title]),
        );
        const shorterByPath = new Map(SEARCH_SNIPPET_LENGTHS_SNAPSHOT.map((page) => [page.path, page]));
        const beforeShortening = expected.map(({ path: routePath }) => {
            const basePage = pageSnapshotByPath.get(routePath);
            const landmarkTitle = landmarkTitleByPath.get(routePath);
            const snapshotPage = basePage && landmarkTitle
                ? { ...basePage, title: landmarkTitle, metaTitle: landmarkTitle }
                : basePage;
            const educatorExtension = educatorExtensionByPath.get(routePath);
            const page = snapshotPage && educatorExtension ? { ...snapshotPage, ...educatorExtension } : snapshotPage;
            const pressSeo = pressSeoByPath.get(routePath);
            if (page && pressSeo) {
                return {
                    ...page,
                    title: pressSeo.title,
                    metaTitle: pressSeo.metaTitle,
                    metaDescription: pressSeo.metaDescription,
                };
            }
            if (page?.path === NASHVILLE_BOOKING_SNAPSHOT.signupPage.path) {
                const { title, metaTitle, metaDescription, robots } = NASHVILLE_BOOKING_SNAPSHOT.signupPage;
                return { ...page, title, metaTitle, metaDescription, robots };
            }
            if (page?.path === EINDHOVEN_NOW_OPEN_SNAPSHOT.page.path) {
                return { ...page, ...EINDHOVEN_NOW_OPEN_SNAPSHOT.page };
            }
            return page?.path === PHILADELPHIA_NOW_OPEN_SNAPSHOT.page.path
                ? { ...page, metaDescription: PHILADELPHIA_NOW_OPEN_SNAPSHOT.page.metaDescription }
                : page;
        });

        // The last migration only changes a page that still has the text it replaces.
        const effectiveSnapshot = beforeShortening.map((page) => {
            const shorter = page && shorterByPath.get(page.path);
            if (!shorter || page.metaTitle !== shorter.previousTitle || page.metaDescription !== shorter.previousDescription) return page;
            return { ...page, title: shorter.title, metaTitle: shorter.title, metaDescription: shorter.description };
        });

        expect(effectiveSnapshot).toEqual(expected);
    });

    it('keeps the content sync migrations writing their snapshots', () => {
        const migration = fs.readFileSync(
            path.join(root, 'cms/migrations/20260730_151000_sync_live_site_to_cms.ts'),
            'utf8',
        );
        const temporaryRollerMigration = fs.readFileSync(
            path.join(root, 'cms/migrations/20260810_170000_houston_philadelphia_roller_routes.ts'),
            'utf8',
        );
        const jotformReactivationMigration = fs.readFileSync(
            path.join(root, 'cms/migrations/20260901_090000_houston_philadelphia_jotform_reactivation.ts'),
            'utf8',
        );
        const backToSchoolMigration = fs.readFileSync(
            path.join(root, 'cms/migrations/20260811_210000_houston_back_to_school_pages.ts'),
            'utf8',
        );
        const philadelphiaEducatorsMigration = fs.readFileSync(
            path.join(root, 'cms/migrations/20260820_090000_philadelphia_educators_page.ts'),
            'utf8',
        );
        const tmOpsEducatorsMigration = fs.readFileSync(
            path.join(root, 'cms/migrations/20260820_100000_tm_ops_educators_pages.ts'),
            'utf8',
        );
        const brusselsBackToSchoolMigration = fs.readFileSync(
            path.join(root, 'cms/migrations/20260902_090000_brussels_back_to_school_sale.ts'),
            'utf8',
        );
        const usSchoolNightPromotionMigration = fs.readFileSync(
            path.join(root, 'cms/migrations/20260908_090000_school_night_promotions.ts'),
            'utf8',
        );
        const pressSeoMigration = fs.readFileSync(
            path.join(root, 'cms/migrations/20260819_100000_press_seo.ts'),
            'utf8',
        );
        const pressReleaseScopeMigration = fs.readFileSync(
            path.join(root, 'cms/migrations/20260819_110000_press_release_scope.ts'),
            'utf8',
        );

        expect(pressSeoMigration).toContain('PRESS_SEO_SNAPSHOT');
        expect(pressReleaseScopeMigration).toContain('"location_slug" = NULL');
        expect(temporaryRollerMigration).toContain('location.previousGroupFormUrl');
        expect(temporaryRollerMigration).toContain('await writeGroupFormUrls(db, false)');
        expect(jotformReactivationMigration).toContain('location.previousGroupFormUrl');
        expect(jotformReactivationMigration).toContain('await writeGroupFormUrls(db, false)');
        expect(backToSchoolMigration).toContain('HOUSTON_BACK_TO_SCHOOL_PAGE_SNAPSHOT');
        expect(backToSchoolMigration).toContain('ON CONFLICT ("path") DO NOTHING');
        expect(philadelphiaEducatorsMigration).toContain('PHILADELPHIA_EDUCATORS_PAGE_SNAPSHOT');
        expect(philadelphiaEducatorsMigration).toContain('ON CONFLICT ("path") DO NOTHING');
        expect(tmOpsEducatorsMigration).toContain('TM_OPS_EDUCATORS_PAGE_SNAPSHOT');
        expect(tmOpsEducatorsMigration).toContain('ON CONFLICT ("path") DO NOTHING');
        expect(brusselsBackToSchoolMigration).toContain('BRUSSELS_BACK_TO_SCHOOL_PAGE_SNAPSHOT');
        expect(brusselsBackToSchoolMigration).toContain('BRUSSELS_BACK_TO_SCHOOL_ANNOUNCEMENT_SNAPSHOT');
        expect(brusselsBackToSchoolMigration).toContain('ON CONFLICT ("path") DO NOTHING');
        expect(usSchoolNightPromotionMigration).toContain('US_SCHOOL_NIGHT_PAGE_SNAPSHOT');
        expect(usSchoolNightPromotionMigration).toContain('US_SCHOOL_NIGHT_ANNOUNCEMENT_SNAPSHOT');
        expect(usSchoolNightPromotionMigration).toContain('ON CONFLICT ("path") DO NOTHING');
        expect(migration).toContain('LIVE_SITE_LOCATION_SNAPSHOT');
        expect(migration).toContain('LIVE_SITE_PAGE_SNAPSHOT');
        expect(migration).toContain('"announcement_banners"');
    });
});
