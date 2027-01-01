// Moved from tests/smoke/site-location.spec.js: these read only what the build wrote into
// the location pages, so they need no browser.
import assert from 'node:assert/strict';
import { attr, distFile, hasClass, page, routeFile, text } from './dom.mjs';
import { routeRegistry } from '../../src/lib/route-registry.mjs';

// The one link in `scope` whose text names it, like Playwright's getByRole('link', { name }).
function linkNamed(built, scope, name) {
  const wanted = name.toLowerCase();
  const links = built.$$(`${scope} a[href]`)
    .filter((link) => (attr(link, 'aria-label') || text(link)).toLowerCase().includes(wanted));
  assert.equal(links.length, 1, `${built.route}: one "${name}" link in ${scope}`);
  return links[0];
}

function isInside(el, ancestor) {
  for (let node = el._parentElement; node; node = node._parentElement) if (node === ancestor) return true;
  return false;
}

function only(built, selector) {
  const found = built.$$(selector);
  assert.equal(found.length, 1, `${built.route}: one ${selector}`);
  return found[0];
}

export const checks = [
  {
    name: 'the ended $15 bonus offer pages redirect to their venue and nothing links to them',
    profile: 'us',
    run() {
      const redirects = distFile('_redirects').split('\n');
      for (const slug of ['philadelphia', 'houston', 'dallas', 'orland-park', 'manassas', 'mount-prospect']) {
        for (const prefix of ['', '/es']) {
          assert.equal(routeFile(`${prefix}/${slug}/bonus-offer`), null, `${prefix}/${slug}/bonus-offer must not be built`);
          assert.ok(redirects.includes(`${prefix}/${slug}/bonus-offer ${prefix}/${slug} 301`), `${prefix}/${slug}/bonus-offer redirects`);
          for (const route of [`${prefix}/${slug}`, `${prefix}/${slug}/promos`]) {
            const built = page(route);
            assert.equal(built.$$('a[href*="bonus-offer"]').length, 0, `${route}: no link to the offer`);
            assert.equal(built.$$('.ticker-bar').length, 0, `${route}: no ticker`);
            assert.doesNotMatch(built.html, /\$15 (bonus|de crédito|de bono)/i, `${route}: no offer text`);
          }
        }
      }
    },
  },
  {
    name: 'Dallas and Nashville fixed ticket buttons identify the venue without a second click handler',
    profile: 'us',
    run() {
      for (const slug of ['dallas', 'nashville']) {
        const venue = page('/' + slug);
        for (const selector of ['.nav .btn-tickets', '.mobile-menu-cta .btn-tickets', '.mobile-book-bar .mobile-book-btn']) {
          const button = only(venue, selector);
          assert.equal(attr(button, 'data-tm-booking-kind'), 'tickets');
          assert.equal(attr(button, 'data-tm-location'), slug);
          assert.equal(attr(button, 'data-tm-roller-checkout'), attr(button, 'href'));
          assert.ok(attr(button, 'data-tm-booking-trigger') == null);
        }
      }
    },
  },
  {
    name: 'homepage omits the retired Orland Park announcement ticker',
    profile: 'us',
    run() {
      const home = page('/');
      assert.equal(home.$$('.ticker-bar').length, 0, '.ticker-bar count');
      assert.ok(hasClass(home.$('#nav'), 'nav--no-ticker'), '#nav has nav--no-ticker');
      assert.ok(!text(home.$('body')).includes('ORLAND PARK NOW OPEN'), 'body omits ORLAND PARK NOW OPEN');
    },
  },
  {
    name: 'US location selector distinguishes upcoming venues and newly opened Eindhoven',
    profile: 'us',
    run() {
      const home = page('/');
      const tags = home.$$('#locationDropdown a .coming-soon-tag');
      const badgeSlugs = home.$$('#locationDropdown a')
        .filter((link) => tags.some((tag) => isInside(tag, link)))
        .map((link) => attr(link, 'data-tm-location-slug'));
      assert.deepEqual([...badgeSlugs].sort(), ['boston', 'dallas', 'eindhoven', 'nashville', 'scottsdale']);
      for (const slug of ['dallas', 'eindhoven']) {
        assert.equal(text(only(home, `#locationDropdown a[data-tm-location-slug="${slug}"] .coming-soon-tag`)), 'NOW OPEN', `${slug} badge`);
        assert.ok(hasClass(only(home, `#locationDropdown a[data-tm-location-slug="${slug}"]`), 'location-open-now'), `${slug} is location-open-now`);
      }
    },
  },
  {
    name: 'Dallas offers booking without the retired free-ticket signup',
    profile: 'us',
    run() {
      const dallas = page('/dallas');
      const cta = dallas.$('.nav .btn-tickets');
      assert.match(attr(cta, 'data-tm-roller-checkout') || '', /^https:\/\/book\.dallas\.timemission\.com\/TimeMissiondallas\//);
      assert.equal(dallas.$$('a[href*="/dallas/signup"]').length, 0, 'links to /dallas/signup');
      assert.ok(!text(dallas.$('main')).includes('Ticket Sign-Up'), 'main omits Ticket Sign-Up');
      assert.ok(text(cta).includes('Book Now'), 'nav CTA says Book Now');
    },
  },
  {
    name: 'Nashville books on Roller and no longer links to the free-ticket sign-up',
    profile: 'us',
    run() {
      const nashville = page('/nashville');
      const cta = nashville.$('.nav .btn-tickets');
      assert.match(attr(cta, 'data-tm-roller-checkout') || '', /book\.nashville\.timemission\.com\/timemissionnashville\//);
      assert.ok(text(cta).includes('Book Now'), 'nav CTA says Book Now');
      assert.equal(nashville.$$('a[href*="/nashville/signup"]').length, 0, 'links to /nashville/signup');
      // The browser test looked for a shown one because phones hide the hero button; desktop shows it.
      assert.ok(nashville.$$('main [data-tm-booking-trigger][data-tm-location="nashville"]').length > 0, 'a Nashville booking trigger in <main>');
    },
  },
  {
    name: 'Philadelphia is now open across its banner, selector, and booking experience',
    profile: 'us',
    run() {
      const checkoutUrl = 'https://book.philadelphia.timemission.com/timemissionphiladelphiapa/onlinecheckout/en-us/home';
      const philadelphia = page('/philadelphia');
      assert.equal(philadelphia.title(), 'Time Mission Philadelphia, PA in Center City');
      assert.equal(philadelphia.$$('.tm-closure-strip').length, 0, '.tm-closure-strip count');
      assert.equal(philadelphia.$$('#temporaryClosureModal').length, 0, '#temporaryClosureModal count');
      assert.equal(philadelphia.$$('.ticker-bar').length, 0, '.ticker-bar count');
      const menuLink = philadelphia.$('#locationDropdown a[data-tm-location-slug="philadelphia"]');
      assert.ok(menuLink, 'Philadelphia is in the location menu');
      assert.equal(philadelphia.$$('.coming-soon-tag').filter((tag) => isInside(tag, menuLink)).length, 0, 'menu badge');
      const hero = only(philadelphia, '.hero-cta .btn-location-book');
      assert.equal(attr(hero, 'href'), '#');
      assert.equal(attr(hero, 'data-tm-booking-trigger'), '');
      assert.equal(attr(hero, 'data-tm-booking-url'), checkoutUrl);
      const nav = only(philadelphia, '.nav-right .btn-tickets');
      assert.equal(attr(nav, 'href'), '#');
      assert.equal(attr(nav, 'data-tm-booking-trigger'), '');
    },
  },
  {
    name: 'location pages link to their own subpages from the Groups card',
    profile: 'us',
    run() {
      const routes = routeRegistry.routes;
      const hasHoustonHolidayPage = routes.some((route) => route.canonicalPath === '/houston/holiday-party' && route.sitemap === true);
      const links = '#groups .location-local-links';

      const westNyack = page('/west-nyack');
      assert.equal(text(only(westNyack, `${links} .location-local-links-label`)), 'At Time Mission West Nyack');
      assert.equal(attr(linkNamed(westNyack, links, 'Creator Program'), 'href'), '/west-nyack/creators');

      const houston = page('/houston');
      assert.equal(attr(linkNamed(houston, links, 'Educators'), 'href'), '/houston/educators');
      const holidays = houston.$$('#groups .groups-event-type').filter((el) => text(el).includes('Holidays'));
      assert.equal(holidays.length, 1, 'one Holidays event type');
      assert.equal(attr(holidays[0], 'href'), hasHoustonHolidayPage ? '/houston/holiday-party' : '/groups/holidays');

      // Every open US location links to its SEO landing pages.
      const edison = page('/edison');
      assert.equal(attr(linkNamed(edison, links, 'Things to Do'), 'href'), '/edison/things-to-do');
      assert.equal(attr(linkNamed(edison, links, 'Kids & Family'), 'href'), '/edison/kids-and-family');
      assert.equal(attr(linkNamed(edison, links, 'Birthday Parties'), 'href'), '/edison/birthday-parties');
    },
  },
];
