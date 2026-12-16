// Nashville is open: the ticker says so with no link, the /nashville page title says
// Now Open, and the 50% off grand opening page (/nashville/grand-opening, now a redirect
// to /nashville) loses its CMS page row. Opening hours were already in the CMS.
export const NASHVILLE_NOW_OPEN_SNAPSHOT = {
  slug: 'nashville',
  previousTicker: 'OPENING OFFER: 50% OFF TICKETS',
  ticker: 'NASHVILLE NOW OPEN',
  removedPagePath: '/nashville/grand-opening',
  // Opening hours as the CMS already has them (from the Yext hours sync); the migration doesn't write them.
  hours: {
    mon: { open: '12:00', close: '21:00', label: '12pm - 9pm' },
    tue: { open: '12:00', close: '21:00', label: '12pm - 9pm' },
    wed: { open: '12:00', close: '21:00', label: '12pm - 9pm' },
    thu: { open: '12:00', close: '21:00', label: '12pm - 9pm' },
    fri: { open: '12:00', close: '00:00', label: '12pm - Midnight' },
    sat: { open: '10:00', close: '00:00', label: '10am - Midnight' },
    sun: { open: '10:00', close: '20:00', label: '10am - 8pm' },
  },
  page: {
    path: '/nashville',
    title: 'Time Mission Nashville, TN | Now Open',
    metaTitle: 'Time Mission Nashville, TN | Now Open',
    metaDescription: 'Time Mission Nashville is now open at 209 10th Avenue South in Nashville, TN. Book your mission now.',
    robots: 'index,follow',
    ogImage: '/assets/photos/experiences/Time-Mission_Magma_Mayhem-2.jpg',
    twitterImage: '/assets/photos/experiences/Time-Mission_Magma_Mayhem-2.jpg',
  },
  previousPage: {
    title: 'Time Mission Nashville, TN | Coming Soon',
    metaTitle: 'Time Mission Nashville, TN | Coming Soon',
    metaDescription: 'Time Mission Nashville is coming soon in Nashville, TN. Contact the location team for launch timing and opening updates.',
  },
} as const;
