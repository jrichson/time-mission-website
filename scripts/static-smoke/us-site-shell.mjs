// Moved from tests/smoke/site.spec.js and tests/smoke/shell-contracts.spec.js: these read
// only the built files (the booking-label checks ran with JavaScript turned off).
import assert from 'node:assert/strict';
import { attr, distExists, distFile, page, routeFile, text } from './dom.mjs';

const bookingLabelCases = [
  ['/dallas', 'Book Now', 'https://book.dallas.timemission.com/TimeMissiondallas/onlinecheckout/en-US/products'],
  ['/nashville', 'Book Now', 'https://book.nashville.timemission.com/timemissionnashville/onlinecheckout/en-us/home'],
];

export const checks = [
  {
    name: 'historical .html URLs are served or redirected (preview vs production redirects)',
    profile: 'us',
    run() {
      // Cloudflare `_redirects` maps `/faq.html` -> `/faq` (301); without a rule, Pages serves the
      // built faq.html. Either keeps old inbound links working, as long as the page is built.
      const rule = distExists('_redirects') && distFile('_redirects').split('\n')
        .map((line) => line.trim().split(/\s+/))
        .find(([from]) => from === '/faq.html');
      if (rule) assert.ok(routeFile(rule[1]), `/faq.html redirects to ${rule[1]}, which is not built`);
      else assert.ok(distExists('faq.html'), '/faq.html is neither redirected in _redirects nor built');
    },
  },
  ...bookingLabelCases.map(([route, label, href]) => ({
    name: `preserves ${label} on every shell CTA at ${route}`,
    profile: 'us',
    run() {
      const built = page(route);
      for (const selector of ['.nav-right .btn-tickets', '.mobile-book-btn', '.mobile-menu-cta .btn-tickets']) {
        const found = built.$$(selector);
        assert.equal(found.length, 1, `${route}: one ${selector}`);
        assert.equal(text(found[0]), label, `${route} ${selector} text`);
        assert.equal(attr(found[0], 'href'), href, `${route} ${selector} href`);
        assert.equal(attr(found[0], 'data-tm-booking-trigger'), null, `${route} ${selector} has no data-tm-booking-trigger`);
      }
    },
  })),
];
