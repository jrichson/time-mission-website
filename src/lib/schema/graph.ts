import { allLocations } from '../../data/locations';
import { articleNode } from './article';
import { organizationNode } from './organization';
import { websiteNode } from './website';
import { serviceNode } from './service';
import { breadcrumbNode, type Crumb } from './breadcrumb';
import { localBusinessNode } from './localBusiness';
import { faqPageNode, type FaqEntry } from './faqPage';
import { homeHeroMediaNodes } from './media';

interface Graph {
    '@context': 'https://schema.org';
    '@graph': unknown[];
}

function withContext(nodes: unknown[]): Graph {
    return { '@context': 'https://schema.org', '@graph': nodes };
}

/** Safely encode for embedding in a <script type="application/ld+json"> body. */
export function serializeGraph(graph: Graph): string {
    return JSON.stringify(graph).replace(/</g, '\\u003c');
}

export function buildHomeGraph(): Graph {
    return withContext([organizationNode(), websiteNode(), ...homeHeroMediaNodes()]);
}

export function buildSimpleGraph(crumbs?: Crumb[], extraNodes: unknown[] = []): Graph {
    const nodes: unknown[] = [organizationNode()];
    if (crumbs && crumbs.length > 1) nodes.push(breadcrumbNode(crumbs));
    nodes.push(...extraNodes);
    return withContext(nodes);
}

export function buildArticleGraph(opts: {
    canonicalPath: string;
    crumbs: Crumb[];
    datePublished: string;
    description: string;
    headline: string;
    image: string;
    newsArticle?: boolean;
}): Graph {
    return withContext([
        organizationNode(),
        breadcrumbNode(opts.crumbs),
        articleNode(opts),
    ]);
}

/**
 * Builds the graph for a group-event landing page. Adds a Service node
 * alongside the standard Organization + BreadcrumbList so AI search
 * engines treat each /groups/<type> page as a distinct commercial offering.
 * National group pages carry no FAQPage markup; /faq, the venue pages and the venues' own
 * group pages do (see faqPage.ts).
 */
export function buildGroupEventGraph(opts: {
    canonicalPath: string;
    crumbs: Crumb[];
    serviceName: string;
    serviceType: string;
    serviceDescription: string;
    faqs?: unknown[];
    /** Venue-specific group pages: the venue that hosts the event. */
    venueSlug?: string;
    /** Local group pages: every question the page shows, listed as FAQPage about the venue. */
    pageFaqs?: FaqEntry[];
}): Graph {
    const venue = opts.venueSlug ? allLocations.find((l) => l.slug === opts.venueSlug) : undefined;
    if (opts.venueSlug && !venue) throw new Error(`buildGroupEventGraph: unknown slug ${opts.venueSlug}`);
    // Reuse the venue page's business node (same @id) so the service and the venue are one entity.
    const business = venue ? localBusinessNode(venue, `/${venue.slug}`) : null;
    const nodes: unknown[] = [
        organizationNode(),
        breadcrumbNode(opts.crumbs),
        serviceNode({
            canonicalPath: opts.canonicalPath,
            name: opts.serviceName,
            serviceType: opts.serviceType,
            description: opts.serviceDescription,
            providerId: business ? business['@id'] : undefined,
            areaServed: venue?.localFacts ? (venue.localFacts.areaServed ?? [venue.localFacts.area]) : undefined,
        }),
    ];
    if (business) nodes.push(business);
    const faq = opts.pageFaqs?.length ? faqPageNode(opts.canonicalPath, opts.pageFaqs, business?.['@id']) : null;
    if (faq) nodes.push(faq);
    return withContext(nodes);
}

export function buildFaqGraph(items: FaqEntry[]): Graph {
    const faq = faqPageNode('/faq', items);
    return withContext([organizationNode(), ...(faq ? [faq] : [])]);
}

export function buildLocationGraph(
    slug: string,
    canonicalPath: string,
    crumbs: Crumb[],
    faqItems: FaqEntry[] = [],
): Graph {
    const loc = allLocations.find((l) => l.slug === slug);
    if (!loc) throw new Error(`buildLocationGraph: unknown slug ${slug}`);

    const nodes: unknown[] = [organizationNode(), breadcrumbNode(crumbs)];

    const business = localBusinessNode(loc, canonicalPath);
    if (business) nodes.push(business);

    const faq = faqPageNode(canonicalPath, faqItems, business?.['@id']);
    if (faq) nodes.push(faq);

    return withContext(nodes);
}
