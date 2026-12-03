// What is approved in the CMS but not on the live websites yet. Each site build
// stamps data/site-profile.json with `contentAsOf`, the time it started reading
// CMS content. Anything approved and saved after the older of the two stamps
// may not be live on both sites.
import type { Payload } from 'payload';

import { LIVE_SITES } from './cms-deploy-gate.js';
import { docTitle, type ReviewCollection } from './review-diff';
import { localFactsShown } from './site-settings.js';
import { isVenueManager } from './venue-scope.js';

const FETCH_TIMEOUT_MS = 8_000;
const CACHE_MS = 60_000;
const LIST_LIMIT = 200;

export type LiveContentAsOf = { eu: Date | null; oldest: Date | null; us: Date | null };

export type WaitingCollection =
  | 'announcement-banners'
  | 'blog-posts'
  | 'landings'
  | 'local-facts'
  | 'local-group-pages'
  | 'location-details'
  | 'site-pages';

export type WaitingChange = {
  collection: WaitingCollection;
  id: number | string;
  published: boolean;
  title: string;
  updatedAt: string;
};

// The collections the public site build reads (src/lib/payload/load.ts and
// scripts/generate-public-locations.mjs).
export const LIVE_CONTENT_COLLECTIONS: WaitingCollection[] = [
  'location-details',
  'local-facts',
  'local-group-pages',
  'announcement-banners',
  'blog-posts',
  'landings',
  'site-pages',
];

// Venue managers change only these, so their list is limited to them.
const VENUE_MANAGER_COLLECTIONS: WaitingCollection[] = [
  'location-details',
  'local-facts',
  'local-group-pages',
  'announcement-banners',
  'blog-posts',
];

export const WAITING_COLLECTION_LABELS: Record<WaitingCollection, string> = {
  'announcement-banners': 'Announcement',
  'blog-posts': 'Blog post',
  landings: 'Campaign page',
  'local-facts': 'Local facts',
  'local-group-pages': 'Group page',
  'location-details': 'Venue hours and details',
  'site-pages': 'Search preview',
};

export function waitingChangeHref(change: Pick<WaitingChange, 'collection' | 'id'>): string {
  switch (change.collection) {
    case 'blog-posts':
      return `/blog/${encodeURIComponent(String(change.id))}`;
    case 'landings':
      return `/landings/${encodeURIComponent(String(change.id))}`;
    case 'announcement-banners':
      return '/announcements';
    case 'site-pages':
      return '/search';
    case 'local-facts':
      return '/locations/facts';
    case 'local-group-pages':
      return '/locations/groups';
    default:
      return '/locations/bulk';
  }
}

let cached: { at: number; value: LiveContentAsOf } | null = null;

function parseStamp(value: unknown): Date | null {
  if (typeof value !== 'string' || !value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

async function siteStamp(origin: string, fetchImpl: typeof fetch): Promise<Date | null> {
  try {
    const res = await fetchImpl(`${origin}/data/site-profile.json?ts=${Date.now()}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { contentAsOf?: unknown };
    return parseStamp(body?.contentAsOf);
  } catch {
    return null;
  }
}

/** When each live site last read CMS content. Never throws; unknown values are null. */
export async function liveContentAsOf(
  options: { fetchImpl?: typeof fetch; now?: number } = {},
): Promise<LiveContentAsOf> {
  // Local testing only: pretend both sites were built at this time.
  const override = process.env.NODE_ENV !== 'production' ? process.env.CMS_LIVE_CONTENT_AS_OF_OVERRIDE : undefined;
  if (!options.fetchImpl && override && Number.isFinite(Date.parse(override))) {
    const date = new Date(override);
    return { eu: date, oldest: date, us: date };
  }
  const now = options.now ?? Date.now();
  if (!options.fetchImpl && cached && now - cached.at < CACHE_MS) return cached.value;

  const fetchImpl = options.fetchImpl ?? fetch;
  const [us, eu] = await Promise.all([siteStamp(LIVE_SITES.us, fetchImpl), siteStamp(LIVE_SITES.eu, fetchImpl)]);
  const oldest = us && eu ? (us.getTime() <= eu.getTime() ? us : eu) : null;
  const value = { eu, oldest, us };
  if (!options.fetchImpl) cached = { at: now, value };
  return value;
}

export function clearLiveContentCache(): void {
  cached = null;
}

type CmsUser = { collection?: string; id: number | string; role?: string | null; venues?: unknown };
type WaitingDoc = { id: number | string; published?: boolean | null; updatedAt?: string } & Record<string, unknown>;

function titleFor(collection: WaitingCollection, doc: WaitingDoc): string {
  if (collection === 'site-pages') {
    return String(doc.title || doc.path || 'Untitled page');
  }
  return docTitle(collection as ReviewCollection, doc);
}

/**
 * Approved changes saved after the live sites last read the CMS, newest first.
 * Returns null when the live sites' content time is unknown, so callers can say
 * so instead of showing a wrong list. Changes still waiting for review are left
 * out: they are not approved, and deploys skip them.
 */
export async function changesWaitingToGoLive(
  payload: Payload,
  user: CmsUser,
  options: { asOf?: LiveContentAsOf } = {},
): Promise<WaitingChange[] | null> {
  const asOf = options.asOf ?? (await liveContentAsOf());
  if (!asOf.oldest) return null;
  const since = asOf.oldest.toISOString();
  const showFacts = await localFactsShown(payload);
  const collections = (isVenueManager(user) ? VENUE_MANAGER_COLLECTIONS : LIVE_CONTENT_COLLECTIONS).filter(
    // Hidden local facts don't go live at the next deploy, so they aren't "waiting".
    (collection) => showFacts || collection !== 'local-facts',
  );

  const results = await Promise.all(
    collections.map(async (collection) => {
      try {
        const result = await payload.find({
          collection: collection as never,
          depth: 0,
          limit: LIST_LIMIT,
          overrideAccess: false,
          sort: '-updatedAt',
          user: user as never,
          where: {
            and: [
              { updatedAt: { greater_than: since } },
              { published: { equals: true } },
              ...(collection === 'landings' || collection === 'site-pages'
                ? []
                : [{ needsReview: { not_equals: true } }]),
            ],
          } as never,
        });
        return (result.docs as unknown as WaitingDoc[]).map((doc) => ({
          collection,
          id: doc.id,
          published: doc.published === true,
          title: titleFor(collection, doc),
          updatedAt: String(doc.updatedAt || ''),
        }));
      } catch (error) {
        payload.logger?.error?.(
          `[live-content] could not list ${collection}: ${error instanceof Error ? error.message : String(error)}`,
        );
        return [];
      }
    }),
  );

  return results.flat().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
