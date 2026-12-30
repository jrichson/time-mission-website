import missionsMainRaw from '../partials/missions-main.frag.txt?raw';
import type { LocationRecord } from '../data/locations';

// Shown, in this order, when a venue does not have one of the carousel's own missions.
const SUBSTITUTE_MISSION_IDS = ['1019', '1014', '1021', '1008', '1022', '1024'];

const CAROUSEL_CARD_RE = /^ {12}<div class="experience-card"(?: aria-hidden="true")?>[\s\S]*?^ {12}<\/div>/gm;

interface Mission {
    id: string;
    title: string;
    article: string;
}

const missions: Mission[] = [...missionsMainRaw.matchAll(/<article class="portal-card[^>]*data-mission-id="(\d{4})"[\s\S]*?<\/article>/g)]
    .map(([article, id]) => ({ id, title: capture(article, /<h2 class="portal-title">([^<]*)<\/h2>/), article }));

function capture(source: string, pattern: RegExp): string {
    const match = source.match(pattern);
    if (!match) throw new Error(`Mission card is missing ${pattern}`);
    return match[1].trim();
}

function missionByTitle(card: string): Mission {
    const title = capture(card, /<h3 class="experience-title">([^<]*)<\/h3>/);
    const mission = missions.find((entry) => entry.title === title);
    if (!mission) throw new Error(`Carousel mission ${title} has no card on the missions page`);
    return mission;
}

// Builds a carousel card from the mission's card on the missions page.
function carouselCard({ article, title }: Mission): string {
    const picture = capture(article, /(<picture>[\s\S]*?<\/picture>)/)
        .replace(/ (?:loading|fetchpriority)="[^"]*"/g, '')
        .replace('<img ', '<img loading="lazy" fetchpriority="low" ');
    const badge = capture(article, /(<span class="portal-badge [\s\S]*?<\/span>)/).replace('portal-badge', 'experience-badge');
    const tags = [...article.matchAll(/<span class="meta-tag">([^<]*)<\/span>/g)]
        .map(([, tag]) => `                        <span class="exp-tag">${tag}</span>`)
        .join('\n');
    return `            <div class="experience-card">
                ${picture}
                <div class="experience-overlay">
                    ${badge}
                    <h3 class="experience-title">${title}</h3>
                    <p class="experience-desc">${capture(article, /<p class="portal-desc">([\s\S]*?)<\/p>/)}</p>
                    <div class="experience-tags">
${tags}
                    </div>
                </div>
            </div>`;
}

/** Swaps out carousel missions the venue does not have, in both the cards and their loop copies. */
export function withVenueMissions(mainHtml: string, location: Pick<LocationRecord, 'hiddenMissionIds'>): string {
    const hidden = new Set(location.hiddenMissionIds ?? []);
    if (hidden.size === 0) return mainHtml;

    const shown = new Set([...mainHtml.matchAll(CAROUSEL_CARD_RE)].map(([card]) => missionByTitle(card).id));
    const substitutes = SUBSTITUTE_MISSION_IDS.filter((id) => !hidden.has(id) && !shown.has(id));
    const replacements = new Map<string, string>();
    for (const id of shown) {
        if (!hidden.has(id)) continue;
        const substitute = missions.find((mission) => mission.id === substitutes[0]);
        substitutes.shift();
        replacements.set(id, substitute ? carouselCard(substitute) : '');
    }

    return mainHtml.replace(CAROUSEL_CARD_RE, (card) => {
        const replacement = replacements.get(missionByTitle(card).id);
        if (replacement === undefined) return card;
        return card.includes('class="experience-card" aria-hidden="true"')
            ? replacement.replace('class="experience-card"', 'class="experience-card" aria-hidden="true"')
            : replacement;
    });
}
