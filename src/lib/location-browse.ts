import type { LocationRecord } from '../data/locations';
import { locationsForRegion, type LocationRegion } from './location-list';

/**
 * Groups venues for the location picker and /locations page:
 * country (region) first, then US state or European country, then venue.
 */

const US_STATE_NAMES: Record<string, string> = {
    AZ: 'Arizona',
    IL: 'Illinois',
    MA: 'Massachusetts',
    NJ: 'New Jersey',
    NY: 'New York',
    PA: 'Pennsylvania',
    RI: 'Rhode Island',
    TN: 'Tennessee',
    TX: 'Texas',
    VA: 'Virginia',
};

const COUNTRY_KEYS: Record<string, string> = {
    Belgium: 'be',
    Netherlands: 'nl',
};

export interface LocationArea {
    /** Stable id used for panel ids, e.g. "us-il" or "europe-be". */
    id: string;
    /** Short code shown before the city in flat lists, e.g. "IL". */
    code: string;
    name: string;
    /** i18n key for the area name, when one exists. */
    i18n?: string;
    locations: LocationRecord[];
}

export function locationAreas(locations: LocationRecord[], region: LocationRegion): LocationArea[] {
    const areas = new Map<string, LocationArea>();
    for (const loc of locationsForRegion(locations, region)) {
        let code: string;
        let name: string;
        let i18n: string | undefined;
        if (region === 'europe') {
            name = loc.address.country || loc.countryCode || 'Europe';
            code = COUNTRY_KEYS[name] || (loc.countryCode || name).toLowerCase();
            i18n = COUNTRY_KEYS[name] ? `location.country.${COUNTRY_KEYS[name]}` : undefined;
        } else {
            code = (loc.address.state || loc.countryCode || 'US').toUpperCase();
            name = US_STATE_NAMES[code] || code;
            i18n = US_STATE_NAMES[code] ? `location.state.${code.toLowerCase()}` : undefined;
        }
        const id = `${region}-${code.toLowerCase()}`;
        if (!areas.has(id)) areas.set(id, { id, code, name, i18n, locations: [] });
        areas.get(id)!.locations.push(loc);
    }
    return Array.from(areas.values()).sort((a, b) => a.name.localeCompare(b.name, 'en-US'));
}

export function locationCityName(loc: LocationRecord): string {
    return loc.shortName || loc.address.city || loc.name || loc.id;
}
