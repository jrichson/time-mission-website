// Nashville is open: the ticker says so with no link, and the 50% off grand opening page
// (/nashville/grand-opening, now a redirect to /nashville) loses its CMS page row.
export const NASHVILLE_NOW_OPEN_SNAPSHOT = {
  slug: 'nashville',
  previousTicker: 'OPENING OFFER: 50% OFF TICKETS',
  ticker: 'NASHVILLE NOW OPEN',
  removedPagePath: '/nashville/grand-opening',
} as const;
