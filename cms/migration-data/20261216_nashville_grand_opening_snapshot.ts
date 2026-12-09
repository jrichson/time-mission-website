export const NASHVILLE_GRAND_OPENING_PAGE_SNAPSHOT = [
  {
    path: '/nashville/grand-opening',
    title: '50% Off Tickets: Grand Opening | Time Mission Nashville',
    metaTitle: '50% Off Tickets: Grand Opening | Time Mission Nashville',
    metaDescription:
      'Celebrate the grand opening of Time Mission Nashville with 50% off tickets. Team up and take on 25+ interactive mission rooms. Use code OPEN50.',
    robots: 'index,follow',
    ogImage: '/assets/photos/promos/nashville-grand-opening-1200.webp',
    twitterImage: '/assets/photos/promos/nashville-grand-opening-1200.webp',
  },
] as const;

// The Nashville ticker promotes the grand opening offer and links to its page.
export const NASHVILLE_GRAND_OPENING_TICKER_SNAPSHOT = {
  slug: 'nashville',
  previousTicker: 'NASHVILLE COMING SOON',
  ticker: 'OPENING OFFER: 50% OFF TICKETS',
  linkLabel: 'Learn more',
  linkUrl: '/nashville/grand-opening',
} as const;
