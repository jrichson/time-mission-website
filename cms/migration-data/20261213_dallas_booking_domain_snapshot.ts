// Dallas checkout moves from Roller's ecom host to its own book.dallas.timemission.com domain.
export const DALLAS_BOOKING_DOMAIN_SNAPSHOT = {
  slug: 'dallas',
  bookingUrl: 'https://book.dallas.timemission.com/TimeMissiondallas/onlinecheckout/en-US/products',
  rollerCheckoutUrl: 'https://book.dallas.timemission.com/TimeMissiondallas/onlinecheckout/en-US/products',
  previousBookingUrl: 'https://ecom.roller.app/TimeMissiondallas/onlinecheckout/en-US/products',
} as const;
