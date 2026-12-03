/**
 * Venue-specific group pages (/<venue>/groups and /<venue>/groups/<type>).
 *
 * The text comes from the CMS collection local-group-pages: an intro, up to three
 * "why here" points and up to four questions, written by the venue and approved by
 * Time Mission. A page goes local only when its record is approved and ready; the
 * build writes those pages to public/data/local-group-pages.json
 * (scripts/generate-public-locations.mjs). Every other venue page keeps the shared
 * group page, whose canonical is the national page.
 *
 * A local page reuses the shared page body and adds the venue's intro, points,
 * visitor facts and questions. Text from the CMS and the labels around it are marked
 * data-i18n-fact, so the localization step swaps in translations or keeps the English.
 */
import { allLocations, type LocationRecord } from '../data/locations';
import {
    GROUP_PAGE_TYPES,
    groupPageCopy,
    readLocalGroupPages,
} from '../../scripts/lib/local-group-pages.mjs';
import { groupPagePhoto } from '../../cms/lib/group-page-photos.js';
import { venueFactsSectionHtml } from './venue-facts';

export const LOCAL_GROUP_TYPES = [
    'birthdays',
    'corporate',
    'holidays',
    'field-trips',
    'private-events',
    'bachelor-ette',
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
    intro: Box;
    points: Box[];
    questions: Array<{ q: Box; a: Box }>;
    maxGroupSize: number | null;
    heroPhoto?: string | null;
}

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

function answerSectionHtml(location: LocationRecord, entry: LocalGroupPageEntry): string {
    const size = entry.maxGroupSize
        ? `\n            ${marked('p', groupPageCopy('largestGroup', { location, page: entry.page, count: String(entry.maxGroupSize) }), ' class="local-answer-size"')}`
        : '';
    return `
    <section class="local-answer" aria-labelledby="local-answer-title">
        <div class="local-answer-inner">
            <div class="section-badge" data-page-i18n="ignore">${escapeHtml(location.shortName)}</div>
            ${marked('h2', groupPageCopy('answerTitle', { location, page: entry.page }), ' id="local-answer-title"')}
            ${marked('p', entry.intro.en, ' class="local-answer-lead"')}${size}
        </div>
    </section>`;
}

function pointsSectionHtml(location: LocationRecord, entry: LocalGroupPageEntry): string {
    if (!entry.points.length) return '';
    const items = entry.points
        .map((point) => `
                ${marked('li', point.en)}`)
        .join('');
    return `
    <section class="local-points" aria-labelledby="local-points-title">
        <div class="local-points-inner">
            ${marked('h2', groupPageCopy('pointsTitle', { location, page: entry.page }), ' id="local-points-title"')}
            <ul class="local-points-list">${items}
            </ul>
        </div>
    </section>`;
}

function questionsSectionHtml(location: LocationRecord, entry: LocalGroupPageEntry): string {
    const items = entry.questions
        .map((row) => `
                <div class="local-questions-item">
                    ${marked('h3', row.q.en)}
                    ${marked('p', row.a.en)}
                </div>`)
        .join('');
    return `
    <section class="local-questions" aria-labelledby="local-questions-title">
        <div class="local-questions-inner">
            ${marked('h2', groupPageCopy('questionsTitle', { location, page: entry.page }), ' id="local-questions-title"')}
            <div class="local-questions-list">${items}
            </div>
        </div>
    </section>`;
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
    return `${keyed.slice(0, close)}${line}\n            ${keyed.slice(close)}`;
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
        // The shared groups page opens with a national answer block; the venue page states its own.
        ? sharedBody.replace(/\s*<section class="geo-answer-section"[\s\S]*?<\/section>/, '')
        : sharedBody;
    body = withHeroPhoto(body, localGroupHeroPhoto(entry));
    body = withHeroVenueLine(body, location, entry);
    body = insertAfterFirstSection(body, `${answerSectionHtml(location, entry)}${pointsSectionHtml(location, entry)}`);
    body = insertBeforeMarker(
        body,
        entry.page === 'hub' ? '<section class="faq">' : '<section class="event-page-cta">',
        `${venueFactsSectionHtml(location)}${questionsSectionHtml(location, entry)}\n`,
        label,
    );
    return {
        canonicalPath: entry.path,
        location,
        mainHtml: scopeGroupBodyToVenue(body, entry.slug),
    };
}
