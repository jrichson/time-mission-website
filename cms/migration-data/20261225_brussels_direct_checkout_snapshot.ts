export const BRUSSELS_DIRECT_CHECKOUT_SNAPSHOT = {
  slug: 'brussels',
  // Bancontact Pay can't finish inside the Roller checkout pop-up (it redirects to the
  // bank), so Book Now opens this checkout page instead. Roller support, 21 December 2026.
  bookingUrl: 'https://ecom.roller.app/terminal1/timemission/nl/products',
  previousRollerCheckoutUrl: 'https://ecom.roller.app/terminal1/timemission/nl/products',
} as const;
