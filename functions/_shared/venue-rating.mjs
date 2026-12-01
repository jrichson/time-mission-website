import places from './venue-rating-places.json';

// One Google lookup per venue per day and per Cloudflare location; everyone else gets the cached answer.
const CACHE_SECONDS = 86_400;
const FIELDS = 'rating,userRatingCount';

function json(body, status, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', ...headers },
  });
}

/**
 * GET /api/venue-rating?location=<slug>
 * Returns the venue's current Google rating and review count. Only the venues listed in
 * venue-rating-places.json are accepted, so the endpoint cannot be used to look up other
 * places on our key. Any failure returns an error and the page shows no rating.
 */
export async function venueRating({ env, request, waitUntil }, { fetchImpl = fetch, cache = globalThis.caches?.default } = {}) {
  if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405, { allow: 'GET' });

  const slug = new URL(request.url).searchParams.get('location') || '';
  const placeId = Object.hasOwn(places, slug) ? places[slug] : '';
  if (!placeId) return json({ error: 'unknown_location' }, 404, { 'cache-control': 'public, max-age=3600' });

  const cacheKey = new Request(`https://venue-rating.internal/${placeId}`);
  const cached = await cache?.match(cacheKey);
  if (cached) return cached;

  const key = String(env?.GOOGLE_PLACES_API_KEY || '').trim();
  if (!key) return json({ error: 'not_configured' }, 503, { 'cache-control': 'no-store' });

  let place;
  try {
    const response = await fetchImpl(`https://places.googleapis.com/v1/places/${placeId}`, {
      headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
    });
    if (!response.ok) return json({ error: 'google_error', status: response.status }, 502, { 'cache-control': 'no-store' });
    place = await response.json();
  } catch {
    return json({ error: 'google_unreachable' }, 502, { 'cache-control': 'no-store' });
  }

  const rating = Number(place?.rating);
  const count = Number(place?.userRatingCount);
  if (!(rating >= 1 && rating <= 5) || !Number.isInteger(count) || count < 1) {
    return json({ error: 'no_rating' }, 502, { 'cache-control': 'no-store' });
  }

  const fresh = json(
    { location: slug, rating, count, source: 'Google', fetchedAt: new Date().toISOString() },
    200,
    { 'cache-control': `public, max-age=${CACHE_SECONDS}` },
  );
  if (cache) {
    const store = cache.put(cacheKey, fresh.clone());
    if (typeof waitUntil === 'function') waitUntil(store);
    else await store;
  }
  return fresh;
}
