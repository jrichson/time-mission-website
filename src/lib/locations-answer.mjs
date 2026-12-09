/**
 * Builds the "Where is Time Mission located?" answer for the US site from
 * location status, so the visible copy on /locations and the AI context files
 * cannot drift from the location data. Sentences are fixed (and translated in
 * page-i18n.json); only the venue-name lists change.
 */

const INTRO = 'Time Mission serves guests through open venues and announced expansion markets.';
const OPEN_US = 'Open venues in the United States:';
const COMING_SOON = 'Coming soon:';
const OPEN_EUROPE = 'Open in Europe, with booking through the Time Mission EU site:';
const GUIDANCE =
    "For current booking information, start on the official Locations page, choose the nearest city, and use that location page for tickets, group packages, directions, and contact details. Each location page lists that venue's address, phone number, opening hours, and checkout link, and the group pages cover birthdays, corporate events, field trips, and private events. Hours, prices, and party options differ by venue, so confirm details on the page for the location you plan to visit. Status matters: open venues are playable destinations, while coming-soon pages provide official launch information until those venues open.";

function namesFor(locations, predicate) {
    return locations
        .filter(predicate)
        .map((location) => String(location.shortName || location.name || '').trim())
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b));
}

export function locationsAnswerLists(locations) {
    const list = Array.isArray(locations) ? locations : [];
    return {
        openUs: namesFor(list, (location) => location.region === 'us' && location.status === 'open'),
        comingSoon: namesFor(list, (location) => location.region === 'us' && location.status === 'coming-soon'),
        openEurope: namesFor(list, (location) => location.region === 'europe' && location.status === 'open'),
    };
}

export function buildLocationsAnswer(locations) {
    const { openUs, comingSoon, openEurope } = locationsAnswerLists(locations);
    const parts = [{ label: OPEN_US, names: openUs }, { label: COMING_SOON, names: comingSoon }, { label: OPEN_EUROPE, names: openEurope }]
        .filter((part) => part.names.length > 0);
    const text = [
        INTRO,
        ...parts.map((part) => `${part.label} ${part.names.join(', ')}.`),
        GUIDANCE,
    ].join(' ');
    const textHtml = [
        INTRO,
        ...parts.map((part) => `${part.label} <strong data-page-i18n="ignore">${part.names.join(', ')}</strong>.`),
        GUIDANCE,
    ].join(' ');
    return { text, textHtml };
}
