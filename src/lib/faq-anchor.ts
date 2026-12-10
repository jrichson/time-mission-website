/** Stable id for one FAQ answer on /faq, e.g. faqAnchorId('general', 'How long is a session?') -> 'general-how-long-is-a-session'. */
export function faqAnchorId(sectionId: string, question: string): string {
    const slug = question
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return `${sectionId}-${slug}`;
}
