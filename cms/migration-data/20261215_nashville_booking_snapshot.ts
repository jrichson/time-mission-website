// Nashville tickets are on sale on Roller, so its buttons book instead of
// sending people to the free-ticket sign-up. /nashville/signup becomes the
// unlisted staff QR sign-up page that the other venues have.
export const NASHVILLE_BOOKING_SNAPSHOT = {
  slug: 'nashville',
  bookingUrl: 'https://book.nashville.timemission.com/timemissionnashville/onlinecheckout/en-us/home',
  rollerCheckoutUrl: 'https://book.nashville.timemission.com/timemissionnashville/onlinecheckout/en-us/home',
  signupPage: {
    path: '/nashville/signup',
    title: 'Sign Up | Time Mission Nashville',
    metaTitle: 'Sign Up | Time Mission Nashville',
    metaDescription: 'Sign up for emails and texts from Time Mission Nashville about new missions, events and offers.',
    robots: 'noindex,follow',
    previousTitle: 'Nashville Free Ticket Sign-Up | Time Mission',
    previousMetaDescription: "Sign up for free opening day tickets at Time Mission Nashville, coming soon to 209 10th Avenue South. We'll send your code before tickets drop.",
  },
} as const;
