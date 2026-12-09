import type { LocationRecord } from '../data/locations';
import copy from '../data/site/local-facts-copy.json';

/**
 * The "Visiting <venue>" section and the parking / getting-here questions on a venue
 * page, from the venue's local facts (CMS local-facts collection). Every label, question
 * and fact is marked data-i18n-fact so the localization step can swap in the CMS
 * translation, or keep the English and report it (scripts/lib/local-facts.mjs).
 */

type FactName = 'where' | 'parking' | 'transit' | 'goodFor' | 'localTip';
type CopyKey = keyof typeof copy.en;

const FACT_ORDER: FactName[] = ['where', 'parking', 'transit', 'goodFor', 'localTip'];

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function factCopy(key: CopyKey, name = ''): string {
    return copy.en[key].replaceAll('{name}', name);
}

function factText(location: LocationRecord, name: FactName): string {
    return location.venueFacts?.facts?.[name]?.trim() ?? '';
}

export function hasVenueFacts(location: LocationRecord): boolean {
    return FACT_ORDER.some((name) => factText(location, name));
}

/** The facts block, placed before the venue page's FAQ. Empty when the venue has no facts. */
export function venueFactsSectionHtml(location: LocationRecord): string {
    if (!hasVenueFacts(location)) return '';
    const titleId = `venue-facts-title-${escapeHtml(location.slug)}`;
    const items = FACT_ORDER.filter((name) => factText(location, name))
        .map(
            (name) => `
                <div class="local-facts-item local-facts-item--${name}">
                    <dt data-i18n-fact>${escapeHtml(factCopy(name))}</dt>
                    <dd data-i18n-fact>${escapeHtml(factText(location, name))}</dd>
                </div>`,
        )
        .join('');
    const directions = location.mapUrl
        ? `
            <p class="venue-facts-actions"><a class="venue-facts-directions" href="${escapeHtml(location.mapUrl)}" target="_blank" rel="noopener noreferrer"><span data-i18n-fact>${escapeHtml(factCopy('directions'))}</span></a></p>`
        : '';
    return `
    <section class="local-venue venue-facts" id="visiting" aria-labelledby="${titleId}">
        <div class="local-venue-inner">
            <h2 class="local-venue-title" id="${titleId}" data-i18n-fact>${escapeHtml(factCopy('heading', location.name))}</h2>
            <p class="venue-facts-intro" data-i18n-fact>${escapeHtml(factCopy('intro'))}</p>
            <dl class="local-facts">${items}
            </dl>${directions}
        </div>
    </section>
`;
}

export interface VenueFactFaqItem {
    q: string;
    a: string;
    fact: true;
}

/** Parking and getting-here questions, answered from the facts. */
export function venueFactFaqItems(location: LocationRecord): VenueFactFaqItem[] {
    const items: VenueFactFaqItem[] = [];
    const parking = factText(location, 'parking');
    if (parking) items.push({ q: factCopy('parkingQuestion', location.name), a: parking, fact: true });
    const transit = factText(location, 'transit');
    if (transit) items.push({ q: factCopy('transitQuestion', location.name), a: transit, fact: true });
    return items;
}

/** Puts the facts block just before the FAQ section, or before the final CTA when there is no FAQ. */
export function withVenueFactsSection(html: string, location: LocationRecord): string {
    const section = venueFactsSectionHtml(location);
    if (!section) return html;
    for (const marker of ['<section class="mini-faq', '<section class="cta-section final-cta']) {
        const at = html.indexOf(marker);
        if (at !== -1) {
            const lineStart = html.lastIndexOf('\n', at) + 1;
            return `${html.slice(0, lineStart)}${section}${html.slice(lineStart)}`;
        }
    }
    return `${html}${section}`;
}
