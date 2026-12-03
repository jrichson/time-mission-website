// Which live pages a pending change will touch, read from the live US and EU
// sitemaps. Sitemaps list every public page, including /es, /nl and /fr
// versions, so this stays right as routes change. Noindex pages (such as the
// staff signup pages) are not in a sitemap and are not listed.
import { groupPagePath } from './local-group-pages.js';
import type { ReviewCollection } from './review-diff';

const SITE_ORIGINS = [
  process.env.PAYLOAD_PUBLIC_SITE_ORIGIN?.trim().replace(/\/+$/, '') || 'https://www.timemission.com',
  process.env.PAYLOAD_PUBLIC_EU_SITE_ORIGIN?.trim().replace(/\/+$/, '') || 'https://www.timemission.eu',
];
const CACHE_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;

let cache: { at: number; urls: string[] } | null = null;

async function sitemapUrls(): Promise<string[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.urls;

  const lists = await Promise.all(
    SITE_ORIGINS.map(async (origin) => {
      try {
        const res = await fetch(`${origin}/sitemap.xml`, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
        if (!res.ok) return [];
        const xml = await res.text();
        return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim());
      } catch {
        return [];
      }
    }),
  );
  const urls = lists.flat();
  if (urls.length) cache = { at: Date.now(), urls };
  return urls;
}

// /manassas, /manassas/creators, /es/manassas, /nl/brussels/... on either site.
function venuePages(urls: string[], slug: string): string[] {
  const pattern = new RegExp(`^/(?:[a-z]{2}/)?${slug.replace(/[^a-z0-9-]/g, '')}(?:/|$)`);
  return urls.filter((url) => {
    try {
      return pattern.test(new URL(url).pathname);
    } catch {
      return false;
    }
  });
}

function blogPages(urls: string[], postSlug: string, locationSlug: string): string[] {
  const matches = urls.filter((url) => {
    try {
      const path = new URL(url).pathname.replace(/^\/[a-z]{2}(?=\/)/, '');
      return path === `/blog/${postSlug}` || (locationSlug && path === `/blog/${locationSlug}`) || path === '/blog';
    } catch {
      return false;
    }
  });
  const postUrl = `${SITE_ORIGINS[0]}/blog/${postSlug}`;
  return postSlug && !matches.some((url) => url.endsWith(`/blog/${postSlug}`)) ? [postUrl, ...matches] : matches;
}

export type AffectedPages = {
  note?: string;
  urls: string[];
};

export async function affectedPages(collection: ReviewCollection, doc: Record<string, unknown>): Promise<AffectedPages> {
  const urls = await sitemapUrls();
  const unavailable = urls.length ? undefined : 'Live sitemaps could not be read, so this list may be incomplete.';

  if (collection === 'location-details') {
    const slug = String(doc.locationSlug || '');
    const pages = venuePages(urls, slug);
    return {
      note: unavailable ?? 'Hours also appear in the footer and search data of each page listed.',
      urls: pages.length ? pages : [`${SITE_ORIGINS[0]}/${slug}`],
    };
  }

  if (collection === 'local-facts') {
    const slug = String(doc.locationSlug || '');
    const pages = venuePages(urls, slug).filter((url) => new URL(url).pathname.replace(/^\/(es|nl|fr)(?=\/)/, '') === `/${slug}`);
    return {
      note: unavailable ?? 'Shown in the Visiting section and questions on the venue page, and in its search data.',
      urls: pages.length ? pages : [`${SITE_ORIGINS[0]}/${slug}`],
    };
  }

  if (collection === 'local-group-pages') {
    const path = groupPagePath(String(doc.locationSlug || ''), String(doc.page || ''));
    const pages = urls.filter((url) => new URL(url).pathname.replace(/^\/(es|nl|fr)(?=\/)/, '') === path);
    return {
      note:
        unavailable ??
        (pages.length ? undefined : 'Becomes its own page once it is approved with an intro and at least two questions.'),
      urls: pages.length ? pages : [`${SITE_ORIGINS[0]}${path}`],
    };
  }

  if (collection === 'announcement-banners') {
    if (doc.targetScope === 'global') return { note: 'Shown at the top of every page on both sites.', urls: [] };
    if (doc.targetScope === 'regions') {
      const regions = Array.isArray(doc.targetRegions) ? doc.targetRegions.map((row) => String(row?.region)) : [];
      return { note: `Shown at the top of every page in: ${regions.join(', ') || 'no region selected'}.`, urls: [] };
    }
    const slugs = Array.isArray(doc.targetLocations) ? doc.targetLocations.map((row) => String(row?.locationSlug)) : [];
    return { note: unavailable, urls: slugs.flatMap((slug) => venuePages(urls, slug)) };
  }

  return {
    note: unavailable ?? (doc.published ? undefined : 'Not published, so nothing changes on the website until it is.'),
    urls: blogPages(urls, String(doc.slug || ''), String(doc.locationSlug || '')),
  };
}
