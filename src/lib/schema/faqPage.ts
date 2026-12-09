import { activeSiteProfile } from '../site-profile';

export interface FaqEntry {
    q: string;
    a: string;
}

export interface FaqPageNode {
    '@type': 'FAQPage';
    '@id': string;
    url: string;
    about?: { '@id': string };
    mainEntity: Array<{
        '@type': 'Question';
        name: string;
        acceptedAnswer: { '@type': 'Answer'; text: string };
    }>;
}

/**
 * FAQPage for the questions a page shows. Google limits FAQ rich results to government
 * and health sites, so this earns no rich result; it is here for AI engines, which read
 * question-and-answer markup directly. Pass the same items the page renders.
 */
export function faqPageNode(canonicalPath: string, items: FaqEntry[], aboutId?: string): FaqPageNode | null {
    if (items.length === 0) return null;
    const url = `${activeSiteProfile.origin}${canonicalPath}`;
    return {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        url,
        ...(aboutId ? { about: { '@id': aboutId } } : {}),
        mainEntity: items.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
    };
}
