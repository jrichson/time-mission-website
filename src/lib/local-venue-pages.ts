/**
 * Venue group pages (/<venue>/groups and /<venue>/groups/<type>).
 *
 * A venue page is the national page with the venue's local facts answering each
 * "varies by location" line (LOCAL_SLOTS below), a venue line and facts strip under
 * the heading, an optional approved note, and a short "Getting to" block before the
 * call to action. Every venue whose local facts are shown gets every page
 * (public/data/local-group-pages.json, written by scripts/generate-public-locations.mjs);
 * `indexable` decides whether a page is its own page for Google or names the national
 * page as canonical.
 *
 * Facts, labels and notes are marked data-i18n-fact, so the localization step swaps in
 * translations or keeps the English and reports it.
 */
import { allLocations, type LocationRecord } from '../data/locations';
import { locationPhoneHref } from './location-view';
import {
    GROUP_PAGE_TYPES,
    groupPageCopy,
    landmarkLine,
    pricesLine,
    readLocalGroupPages,
} from '../../scripts/lib/local-group-pages.mjs';
import { groupPagePhoto } from '../../cms/lib/group-page-photos.js';
import { factCopy, venueFactsSectionHtml } from './venue-facts';

export const LOCAL_GROUP_TYPES = [
    'birthdays',
    'corporate',
    'holidays',
    'field-trips',
    'private-events',
    'bachelor-ette',
    'team-building',
    'family-gatherings',
    'youth-groups',
    'date-night',
    'bus-tours',
] as const;
export type LocalGroupType = (typeof LOCAL_GROUP_TYPES)[number];
export type LocalGroupPageId = LocalGroupType | 'hub';

interface Box {
    en: string;
    translations: Record<string, string>;
}

export interface LocalGroupPageEntry {
    slug: string;
    page: LocalGroupPageId;
    path: string;
    note: Box;
    heroPhoto?: string | null;
    /** Its own page for Google; otherwise the canonical is the national page. */
    indexable: boolean;
}

type FactName = 'largestGroup' | 'foodAndCake' | 'eventSpace' | 'parking' | 'prices';

/**
 * The "varies by location" lines each national page leaves open, found by their opening
 * words, and the facts that answer them in order. A fact answers one line per page: a
 * later FAQ answer whose facts were all used is dropped with its question, since the
 * page already answered it. A line whose facts the venue has not filled keeps the
 * national wording. tests/local-group-slots.test.ts checks each line is found once.
 */
export const LOCAL_SLOTS: Record<LocalGroupPageId, Array<{ starts: string; facts: FactName[] }>> = {
    hub: [{ starts: 'Yes! Party room availability and packages vary by location.', facts: ['eventSpace'] }],
    birthdays: [
        { starts: 'Starting at a flat rate per guest, pricing varies by location.', facts: ['prices'] },
        { starts: 'Minimum group size is typically 8 guests.', facts: ['largestGroup'] },
        { starts: 'It varies by location. Some venues have seating areas', facts: ['foodAndCake', 'eventSpace'] },
        { starts: 'Food and drink offerings vary by location.', facts: ['foodAndCake'] },
    ],
    corporate: [
        { starts: 'Starting at a flat per-person rate, pricing varies by location and group size.', facts: ['prices'] },
        { starts: 'From 8-person team offsites up to 125 full-venue buyouts', facts: ['largestGroup'] },
        { starts: 'Varies by location. Some venues have full concessions and catering packages', facts: ['foodAndCake'] },
    ],
    'field-trips': [
        { starts: 'From 10-student small groups up to 125+', facts: ['largestGroup'] },
        { starts: 'Varies by location. Most venues have nearby lunch spots', facts: ['foodAndCake', 'parking'] },
    ],
    'private-events': [
        { starts: 'Varies by location, but most locations do not require a minimum headcount.', facts: ['largestGroup'] },
        { starts: 'Catering and bar options vary by location.', facts: ['foodAndCake'] },
    ],
    holidays: [
        { starts: 'Starting at a flat per-person rate, pricing varies by location and group size. Holiday', facts: ['prices'] },
        { starts: 'From 10-person small teams up to 125 full-venue buyouts', facts: ['largestGroup'] },
        { starts: 'Varies by location. Many venues have holiday-ready food and drink packages', facts: ['foodAndCake'] },
        { starts: 'Most locations can accommodate gift exchange space', facts: ['eventSpace'] },
    ],
    'bachelor-ette': [
        { starts: 'Starting at a flat per-person rate, pricing varies by location and group size. Everything the crew', facts: ['prices'] },
        { starts: 'Varies by location. Some venues offer drink packages or bar options.', facts: ['foodAndCake'] },
    ],
    'team-building': [
        { starts: 'Food and add-ons vary by location. Your venue will confirm', facts: ['foodAndCake'] },
    ],
    'family-gatherings': [
        { starts: 'Teams have two to five players. Larger families split', facts: ['largestGroup'] },
        { starts: 'Most locations offer full-venue buyouts. Party rooms', facts: ['eventSpace'] },
        { starts: 'Varies by location. Food and add-on options differ', facts: ['foodAndCake'] },
    ],
    'youth-groups': [
        { starts: 'Kids play in teams of two to five, and larger groups split', facts: ['largestGroup'] },
        { starts: 'Food, party space and add-ons vary by location. Some venues', facts: ['foodAndCake', 'eventSpace'] },
    ],
    'date-night': [
        { starts: 'Varies by location. Some venues offer food and drinks on site', facts: ['foodAndCake'] },
    ],
    'bus-tours': [
        // The coach parking question keeps the national answer: the parking fact is about cars.
        { starts: 'Capacity varies by location. Larger groups split', facts: ['largestGroup'] },
        { starts: 'Varies by location. Some venues offer food and add-on packages', facts: ['foodAndCake'] },
    ],
};

export interface GroupPagePhoto {
    value: string;
    label: string;
    alt: string;
    base: string;
    width: number;
    height: number;
    large: string | null;
}

/** The approved hero photo chosen for this page, or null to keep the shared page's photo. */
export function localGroupHeroPhoto(entry: LocalGroupPageEntry): GroupPagePhoto | null {
    if (entry.page === 'hub' || !entry.heroPhoto) return null;
    return (groupPagePhoto(entry.heroPhoto) as GroupPagePhoto | null) ?? null;
}

export function heroPhotoSrcset(photo: GroupPagePhoto): string {
    return [`${photo.base}-480.webp 480w`, `${photo.base}-800.webp 800w`, `${photo.base}-1200.webp 1200w`, photo.large]
        .filter(Boolean)
        .join(', ');
}

/** Swaps the shared page's hero picture (the first one on the page) for the chosen photo. */
function withHeroPhoto(html: string, photo: GroupPagePhoto | null): string {
    if (!photo) return html;
    const start = html.indexOf('<picture>');
    const end = html.indexOf('</picture>', start);
    if (start === -1 || end === -1) throw new Error('Group page body has no hero picture');
    const picture =
        `<picture><source srcset="${escapeHtml(heroPhotoSrcset(photo))}" sizes="100vw" type="image/webp">` +
        `<img src="${escapeHtml(`${photo.base}.jpg`)}" alt="${escapeHtml(photo.alt)}" width="${photo.width}" height="${photo.height}" fetchpriority="high" decoding="async"></picture>`;
    return `${html.slice(0, start)}${picture}${html.slice(end + '</picture>'.length)}`;
}

let cachedEntries: LocalGroupPageEntry[] | null = null;

/** The local pages for this build (read once from the file written at build start). */
export function localGroupPageEntries(): LocalGroupPageEntry[] {
    cachedEntries ??= (readLocalGroupPages() as LocalGroupPageEntry[]).filter((entry) =>
        GROUP_PAGE_TYPES.some((type: { value: string }) => type.value === entry.page),
    );
    return cachedEntries;
}

export function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function localGroupPath(slug: string, type?: string): string {
    return type && type !== 'hub' ? `/${slug}/groups/${type}` : `/${slug}/groups`;
}

/** True when this venue has a local page for the group type (or the groups page when type is omitted). */
export function hasLocalGroupPage(slug: string, type?: string): boolean {
    const path = localGroupPath(slug, type);
    return localGroupPageEntries().some((entry) => entry.path === path);
}

function locationBySlug(slug: string): LocationRecord {
    const location = allLocations.find((entry) => entry.slug === slug);
    if (!location) throw new Error(`${slug} missing from src/data/locations`);
    return location;
}

function marked(tag: string, text: string, attributes = ''): string {
    return `<${tag}${attributes} data-i18n-fact>${escapeHtml(text)}</${tag}>`;
}

function factText(location: LocationRecord, name: Exclude<FactName, 'prices'> | 'transit'): string {
    return location.venueFacts?.facts?.[name]?.trim() ?? '';
}

function slotText(location: LocationRecord, name: FactName): string {
    return name === 'prices' ? pricesLine(location) : factText(location, name);
}

/** Closing index (exclusive) of the element that starts at `open`, for elements without nested tags of the same name. */
function elementEnd(html: string, open: number, tag: string): number {
    const close = html.indexOf(`</${tag}>`, open);
    if (close === -1) throw new Error(`Group page body: unclosed <${tag}>`);
    return close + tag.length + 3;
}

/** The FAQ item (question and answer) around `at`, as [start, end). */
function faqItemBounds(html: string, at: number): [number, number] | null {
    const start = html.lastIndexOf('<div class="faq-item', at);
    if (start === -1) return null;
    // The answer text closes three divs: the answer content, the answer, the item.
    let end = at;
    for (let count = 0; count < 3; count += 1) {
        end = html.indexOf('</div>', end);
        if (end === -1) return null;
        end += '</div>'.length;
    }
    const lineStart = html.lastIndexOf('\n', start);
    return [lineStart === -1 ? start : lineStart, end];
}

/**
 * Answers the page's "varies by location" lines from the venue's facts. Returns the
 * html and the facts it used, so the page does not repeat them further down.
 */
export function answerLocalSlots(html: string, location: LocationRecord, page: LocalGroupPageId): { html: string; used: Set<FactName> } {
    const used = new Set<FactName>();
    let body = html;
    for (const slot of LOCAL_SLOTS[page] ?? []) {
        const at = body.indexOf(slot.starts);
        if (at === -1) throw new Error(`${location.slug} ${page}: line "${slot.starts}" not found in the national page`);
        const open = body.lastIndexOf('<', at);
        const tag = /^<([a-z]+)/.exec(body.slice(open))?.[1] ?? '';
        const contentStart = body.indexOf('>', open) + 1;
        const end = elementEnd(body, open, tag);
        const filled = slot.facts.filter((name) => slotText(location, name));
        const fresh = filled.filter((name) => !used.has(name));
        if (!fresh.length) {
            // Every fact that answers it is already on the page: drop the repeated question.
            const bounds = filled.length ? faqItemBounds(body, at) : null;
            if (bounds) body = `${body.slice(0, bounds[0])}${body.slice(bounds[1])}`;
            continue;
        }
        fresh.forEach((name) => used.add(name));
        const answer = fresh.map((name) => marked('span', slotText(location, name))).join(' ');
        body = `${body.slice(0, contentStart)}${answer}${body.slice(end - tag.length - 3)}`;
    }
    return { html: body, used };
}

/** The approved note, under the hero. */
function noteSectionHtml(location: LocationRecord, entry: LocalGroupPageEntry): string {
    const note = entry.note?.en?.trim();
    if (!note) return '';
    return `
    <section class="local-note" aria-label="${escapeHtml(groupPageCopy('noteLabel', { location, page: entry.page }))}">
        <div class="local-note-inner">
            ${marked('p', groupPageCopy('noteLabel', { location, page: entry.page }), ' class="local-note-label"')}
            ${marked('p', note, ' class="local-note-text"')}
        </div>
    </section>`;
}

/** Landmark, street address and phone, under the hero heading. */
function factsStripHtml(location: LocationRecord): string {
    const chips: string[] = [];
    const landmark = landmarkLine(location);
    if (landmark) chips.push(marked('span', landmark, ' class="local-strip-item"'));
    const street = [location.address?.line1, location.address?.line2].filter(Boolean).join(', ');
    if (street) chips.push(`<span class="local-strip-item" data-page-i18n="ignore">${escapeHtml(street)}</span>`);
    const phone = location.contact?.phone?.trim();
    const phoneHref = locationPhoneHref(location);
    if (phone && phoneHref) {
        chips.push(`<a class="local-strip-item" href="${escapeHtml(phoneHref)}" data-page-i18n="ignore">${escapeHtml(phone)}</a>`);
    }
    return chips.length ? `
            <p class="local-strip">${chips.join('')}</p>` : '';
}

/** Parking and getting-here facts with directions, before the call to action. Skips facts the page already used. */
function gettingHereHtml(location: LocationRecord, entry: LocalGroupPageEntry, used: Set<FactName>): string {
    const facts = (['parking', 'transit'] as const)
        .filter((name) => !(name === 'parking' && used.has('parking')))
        .map((name) => factText(location, name))
        .filter(Boolean);
    if (!facts.length && !location.mapUrl) return '';
    const directions = location.mapUrl
        ? `
            <p class="venue-facts-actions"><a class="venue-facts-directions" href="${escapeHtml(location.mapUrl)}" target="_blank" rel="noopener noreferrer"><span data-i18n-fact>${escapeHtml(factCopy('directions'))}</span></a></p>`
        : '';
    return `
    <section class="local-getting-here" aria-labelledby="local-getting-here-title">
        <div class="local-getting-here-inner">
            ${marked('h2', groupPageCopy('gettingHereTitle', { location, page: entry.page }), ' id="local-getting-here-title"')}
            ${facts.map((fact) => marked('p', fact)).join('\n            ')}${directions}
        </div>
    </section>
`;
}

/**
 * Point the shared body at this venue: group links go to the venue's own group pages where
 * they exist, and booking buttons carry the venue so they open its checkout or inquiry form
 * without asking which location.
 */
export function scopeGroupBodyToVenue(html: string, slug: string): string {
    let scoped = html.replace(/href="\/groups(?:\/([a-z-]+))?"/g, (match, type?: string) => (
        hasLocalGroupPage(slug, type) ? `href="${localGroupPath(slug, type)}"` : match
    ));
    scoped = scoped.replace(/data-tm-booking-trigger(?![^>]*data-tm-location)/g, `data-tm-booking-trigger data-tm-location="${slug}"`);
    return scoped;
}

function insertAfterFirstSection(html: string, addition: string): string {
    const end = html.indexOf('</section>');
    if (end === -1) throw new Error('Group page body has no hero section');
    const at = end + '</section>'.length;
    return `${html.slice(0, at)}${addition}${html.slice(at)}`;
}

function insertBeforeMarker(html: string, marker: string, addition: string, label: string): string {
    const at = html.indexOf(marker);
    if (at === -1) throw new Error(`${label}: marker ${marker} not found`);
    // Insert before the section's leading whitespace and comment so the markup stays tidy.
    const lineStart = html.lastIndexOf('\n', at);
    const insertAt = lineStart === -1 ? at : lineStart;
    return `${html.slice(0, insertAt)}${addition}${html.slice(insertAt)}`;
}

function withHeroVenueLine(html: string, location: LocationRecord, entry: LocalGroupPageEntry): string {
    // Some shared headings are swapped at runtime by a shared i18n key. The venue heading has
    // its own text, so the key is dropped and the venue line is translated as a fact.
    const keyed = html.replace(/(<h1\b[^>]*?)\s+data-i18n-html="[^"]*"/, '$1');
    const close = keyed.indexOf('</h1>');
    if (close === -1) throw new Error('Group page body has no h1');
    const line = marked('span', groupPageCopy('heroLine', { location, page: entry.page }), ' class="hero-title-venue"');
    const after = close + '</h1>'.length;
    return `${keyed.slice(0, close)}${line}\n            ${keyed.slice(close, after)}${factsStripHtml(location)}${keyed.slice(after)}`;
}

/** Title and description for the page head, translated through page-i18n.json. */
export function localGroupPageHead(location: LocationRecord, page: LocalGroupPageId) {
    return {
        metaTitle: groupPageCopy('metaTitle', { location, page }),
        metaDescription: groupPageCopy('metaDescription', { location, page }),
        serviceName: `${groupPageCopy('answerTitle', { location, page })}`,
    };
}

export function buildLocalGroupPage(entry: LocalGroupPageEntry, sharedBody: string) {
    const location = locationBySlug(entry.slug);
    const label = entry.path;
    let body = entry.page === 'hub'
        // The shared groups page opens with a national answer block; the venue page has its own facts.
        ? sharedBody.replace(/\s*<section class="geo-answer-section"[\s\S]*?<\/section>/, '')
        : sharedBody;
    body = withHeroPhoto(body, localGroupHeroPhoto(entry));
    body = withHeroVenueLine(body, location, entry);
    const answered = answerLocalSlots(body, location, entry.page);
    body = insertAfterFirstSection(answered.html, noteSectionHtml(location, entry));
    // The groups page carries the full Visiting section; each group type page a short "Getting to" block.
    body = insertBeforeMarker(
        body,
        entry.page === 'hub' ? '<section class="faq">' : '<section class="event-page-cta">',
        entry.page === 'hub' ? `${venueFactsSectionHtml(location)}\n` : gettingHereHtml(location, entry, answered.used),
        label,
    );
    return {
        canonicalPath: entry.path,
        indexable: entry.indexable,
        location,
        mainHtml: scopeGroupBodyToVenue(body, entry.slug),
    };
}
