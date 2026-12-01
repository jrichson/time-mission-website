import faqs from '../data/site/faqs.json';
import { activeSiteProfile } from './site-profile';

/** The /faq sections as shown on this site. The page and its FAQ markup both read this. */
export function visibleFaqSections() {
    return faqs.sections.map((section) => ({
        ...section,
        items: section.items.filter(
            (item) => activeSiteProfile.id !== 'eu' || item.q !== 'Do you offer a military discount?',
        ),
    }));
}
