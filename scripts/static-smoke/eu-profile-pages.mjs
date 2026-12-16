// Moved from tests/smoke/eu-profile.spec.js: these read text, links and metadata that the
// EU build writes into each page. What JavaScript writes or measures stays in that spec.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, attr, hasClass, page, text } from './dom.mjs';

const pageI18n = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'src/data/site/page-i18n.json'), 'utf8'));
const missionAltNames = pageI18n._policy.missionNames;
const missionDisplayNames = missionAltNames.map((name) => name.toUpperCase());

/** The one element matching `selector`, as a strict Playwright locator would require. */
function one(built, selector) {
  const found = built.$$(selector);
  assert.equal(found.length, 1, `${built.route}: expected one "${selector}", found ${found.length}`);
  return found[0];
}

function first(built, selector) {
  const found = built.$(selector);
  assert.ok(found, `${built.route}: no "${selector}"`);
  return found;
}

function none(built, selector) {
  assert.equal(built.$$(selector).length, 0, `${built.route}: "${selector}" must not be rendered`);
}

function hasText(el, expected, label) {
  assert.equal(text(el), expected, label);
}

function containsText(el, expected, label) {
  assert.ok(text(el).includes(expected), `${label}: "${text(el)}" should contain "${expected}"`);
}

export const checks = [
  {
    name: 'round-two Dutch newsletters and reviewed venue content render correctly',
    profile: 'eu',
    run() {
      const about = page('/nl/about');
      hasText(one(about, 'h1'), 'DE GAME IS ECHT', '/nl/about h1');
      hasText(one(about, '.newsletter-section h2'), 'MIS NIETS', '/nl/about newsletter title');
      assert.equal(attr(one(about, '#newsletter-given-name'), 'placeholder'), 'Voornaam');
      hasText(
        one(about, '.newsletter-legal'),
        'Door je in te schrijven ga je akkoord met onze algemene voorwaarden en privacyverklaring.',
        '/nl/about newsletter legal line',
      );

      hasText(
        one(page('/nl/locations'), '.newsletter-inner > p'),
        'Schrijf je in en ontdek nieuwe missies als eerste. Plus sneak peeks, speciale events, ticketacties en meer.',
        '/nl/locations newsletter copy',
      );
      none(page('/nl/groups'), '.group-testimonials');

      const brussels = page('/nl/brussels');
      none(brussels, '#reviews');
      assert.equal(
        attr(one(brussels, 'meta[name="description"]'), 'content'),
        'Time Mission Brussel is open! 25+ immersive Mission rooms in Terminal 1 in Brussel. Boek nu je missie.',
      );
    },
  },
  {
    name: 'Dutch venue route is server localized with reciprocal SEO metadata',
    profile: 'eu',
    run() {
      const antwerp = page('/nl/antwerp');
      assert.equal(antwerp.lang(), 'nl-BE');
      assert.equal(attr(one(antwerp, 'link[rel="canonical"]'), 'href'), 'https://www.timemission.eu/nl/antwerp');
      assert.equal(
        attr(one(antwerp, 'link[rel="alternate"][hreflang="en"]'), 'href'),
        'https://www.timemission.eu/antwerp',
      );
      assert.equal(
        attr(one(antwerp, 'link[rel="alternate"][hreflang="fr-BE"]'), 'href'),
        'https://www.timemission.eu/fr/antwerp',
      );
      hasText(first(antwerp, '[data-i18n="nav.about"]'), 'Over ons', 'nav.about');
      containsText(first(antwerp, '[data-i18n="nav.bookNow"]'), 'Boek nu', 'nav.bookNow');

      const structuredData = antwerp.$$('script[type="application/ld+json"]')
        .map((script) => script.childNodes.map((node) => node.value || '').join(''))
        .join('\n');
      assert.ok(structuredData.includes('https://www.timemission.eu/nl/antwerp'), 'structured data names the Dutch URL');
      assert.ok(!structuredData.includes('https://www.timemission.eu/nl/nl'), 'structured data has no doubled /nl/nl');
      assert.ok(!structuredData.includes('https://www.timemission.eu/nlassets'), 'structured data has no /nlassets');
    },
  },
  {
    name: 'localized EU routes translate page-owned body copy and metadata',
    profile: 'eu',
    run() {
      const routes = [
        {
          path: '/nl/about',
          title: 'Over ons | Time Mission',
          heading: 'DE GAME IS ECHT',
          copySelector: '.about-hero p',
          copy: 'Een beetje escape room, een beetje videogame en helemaal echt.',
          english: 'Part escape room, part video game, all real.',
        },
        {
          path: '/fr/faq',
          title: 'FAQ | Time Mission',
          heading: 'QUESTIONS FRÉQUEMMENT POSÉES',
          copySelector: '.page-header .page-subtitle',
          copy: 'Tout ce que vous devez savoir avant votre aventure Time Mission.',
          english: 'Everything you need to know before your Time Mission adventure.',
        },
        {
          path: '/es/terms',
          title: 'Términos y condiciones | Time Mission',
          heading: 'TÉRMINOS Y CONDICIONES',
          copySelector: '.legal-page > p',
          copy: 'Bienvenido al sitio web de Time Mission.',
          english: "Welcome to Time Mission's website.",
        },
      ];

      for (const route of routes) {
        const built = page(route.path);
        assert.equal(built.title(), route.title, `${route.path} title`);
        hasText(first(built, 'main h1'), route.heading, `${route.path} main h1`);
        const copy = text(first(built, route.copySelector));
        assert.ok(copy.includes(route.copy), `${route.path} ${route.copySelector}: "${copy}" should contain "${route.copy}"`);
        assert.ok(!copy.includes(route.english), `${route.path} ${route.copySelector} still has the English copy`);
      }
    },
  },
  {
    name: 'localized EU mission names and image labels remain in English',
    profile: 'eu',
    run() {
      assert.equal(missionDisplayNames.length, 30);
      assert.equal(missionAltNames.length, 30);

      for (const locale of ['nl', 'fr', 'es']) {
        const built = page(`/${locale}/missions`);
        const titles = built.$$('.portal-title').map(text);
        assert.equal(titles.length, 30, `/${locale}/missions mission titles`);
        assert.deepEqual(titles, missionDisplayNames, `/${locale}/missions mission titles`);
        assert.deepEqual(
          built.$$('.portal-card img').map((image) => attr(image, 'alt')),
          missionAltNames,
          `/${locale}/missions image alt text`,
        );
      }
    },
  },
  {
    name: 'localized EU routes translate their announcement and footer chrome',
    profile: 'eu',
    run() {
      const routes = [
        {
          path: '/nl/antwerp',
          tickerKey: 'ticker.location.antwerp',
          ticker: 'TIME MISSION ANTWERPEN',
          city: 'ANTWERPEN',
          tagline: 'Social gaming in het echt: teams strijden in immersive uitdagingen, dwars door tijd en ruimte.',
          explore: 'Ontdekken',
          address: 'Adres',
          hours: 'Openingstijden',
          directions: 'Routebeschrijving ↗',
          changeLocation: 'Locatie wijzigen',
          rights: 'Alle rechten voorbehouden.',
          developedBy: 'Ontwikkeld door',
          cookiePreferences: 'Cookievoorkeuren',
          firstDay: 'Ma',
        },
        {
          path: '/fr/brussels',
          tickerKey: 'ticker.location.brussels',
          ticker: 'SPÉCIAL SOIRÉE 🍸 – JEU - SAM',
          city: 'BRUXELLES',
          tagline: "Une aventure de jeu social où les équipes s'affrontent dans des défis immersifs à travers le temps et l'espace.",
          explore: 'Explorer',
          address: 'Adresse',
          hours: 'Horaires',
          directions: 'Itinéraire ↗',
          changeLocation: 'Changer de site',
          rights: 'Tous droits réservés.',
          developedBy: 'Développé par',
          cookiePreferences: 'Préférences relatives aux cookies',
          firstDay: 'Lun',
        },
        {
          path: '/es/eindhoven',
          tickerKey: 'ticker.location.eindhoven',
          ticker: '¡EINDHOVEN YA ESTÁ ABIERTO!',
          city: 'EINDHOVEN',
          tagline: 'Una aventura de juego social en la que los equipos compiten en desafíos inmersivos a través del tiempo y el espacio.',
          explore: 'Explorar',
          address: 'Dirección',
          hours: 'Horarios',
          directions: 'Cómo llegar ↗',
          changeLocation: 'Cambiar ubicación',
          rights: 'Todos los derechos reservados.',
          developedBy: 'Desarrollado por',
          cookiePreferences: 'Preferencias de cookies',
          firstDay: 'Lun',
        },
      ];

      for (const route of routes) {
        const built = page(route.path);
        const at = (label) => `${route.path} ${label}`;
        hasText(first(built, `[data-i18n="${route.tickerKey}"]`), route.ticker, at('ticker'));
        hasText(one(built, '.footer-locations-title'), route.city, at('footer city'));
        hasText(one(built, '.footer-brand p'), route.tagline, at('footer tagline'));
        hasText(one(built, '.footer-title[data-i18n="footer.explore"]'), route.explore, at('footer explore'));
        hasText(first(built, '.footer-loc-label'), route.address, at('footer address label'));
        containsText(one(built, '.footer-loc-hours-summary'), route.hours, at('footer hours summary'));
        hasText(one(built, '.footer-loc-map'), route.directions, at('footer directions'));
        hasText(one(built, '.footer-loc-change'), route.changeLocation, at('footer change location'));
        hasText(one(built, '.footer-copyright [data-i18n="footer.rights"]'), route.rights, at('footer rights'));
        hasText(
          one(built, '.footer-developer-credit [data-i18n="footer.developedBy"]'),
          route.developedBy,
          at('footer developed by'),
        );
        const credit = one(built, '.footer-developer-credit a');
        assert.equal(attr(credit, 'href'), 'https://compatible.dev/', at('developer credit link'));
        hasText(credit, 'Compatible Dev', at('developer credit'));
        hasText(one(built, '[data-cc="show-preferencesModal"]'), route.cookiePreferences, at('cookie preferences'));
        const firstDay = text(first(built, '.footer-hours-row span'));
        assert.match(firstDay, new RegExp(`^${route.firstDay}\\b`), at('first footer hours day'));
      }
    },
  },
  {
    name: 'EU navigation lists Europe before the United States',
    profile: 'eu',
    run() {
      const home = page('/');
      const overlayGroups = home.$$('.location-overlay-left .location-group');
      const footerGroups = home.$$('.footer-locations-dropdown .footer-location-group');
      assert.deepEqual(overlayGroups.map((group) => attr(group, 'data-location-region')), ['europe', 'us'], 'location overlay regions');
      assert.deepEqual(footerGroups.map((group) => attr(group, 'data-location-region')), ['europe', 'us'], 'footer regions');

      const europe = '.location-overlay-left .location-group[data-location-region="europe"]';
      const us = '.location-overlay-left .location-group[data-location-region="us"]';
      none(home, `${europe} a[data-tm-location-slug="brussels"] .coming-soon-tag`);
      hasText(one(home, `${europe} a[data-tm-location-slug="eindhoven"] .coming-soon-tag`), 'NOW OPEN', 'Eindhoven tag');
      assert.ok(hasClass(one(home, `${europe} a[data-tm-location-slug="eindhoven"]`), 'location-open-now'), 'Eindhoven is open now');
      // Mission Rewards logins exist for US venues only, so the EU site has no account menu.
      none(home, '#utilityAccountBtn');

      // Dallas and Nashville are open now, so they carry no tag, the same as on the US site.
      for (const slug of ['dallas', 'nashville']) {
        const venue = one(home, `${us} a[data-tm-location-slug="${slug}"]`);
        none(home, `${us} a[data-tm-location-slug="${slug}"] .coming-soon-tag`);
        assert.ok(hasClass(venue, 'location-open-now'), `${slug} is open now`);
        assert.equal(attr(venue, 'href'), `https://www.timemission.com/${slug}`);
      }
      assert.equal(home.$$(`${us} .coming-soon-tag`).length, 2, 'US coming-soon tags');
      for (const slug of ['boston', 'scottsdale']) {
        const location = one(home, `${us} a[data-tm-location-slug="${slug}"]`);
        hasText(one(home, `${us} a[data-tm-location-slug="${slug}"] .coming-soon-tag`), 'Coming Soon', `${slug} tag`);
        assert.equal(attr(location, 'href'), `https://www.timemission.com/${slug}`, `${slug} href`);
        assert.equal(attr(location, 'data-tm-external-location'), 'true', `${slug} is external`);
      }

      const locations = page('/locations');
      assert.equal(attr(first(locations, '.locations-list .loc-group'), 'data-location-region'), 'europe');
      hasText(one(locations, '.loc-row[href="/eindhoven"] .loc-state'), 'NL', 'Eindhoven state');
      none(locations, '.loc-row.is-coming-soon .loc-coming-soon-tag');

      const contact = page('/contact');
      assert.equal(attr(first(contact, '#location optgroup'), 'label'), 'Europe');
      hasText(one(contact, '.general-contact a[href^="mailto:"]'), 'info@timemission.eu', 'general contact email');

      none(home, '.testimonial-card');
    },
  },
  // Spanish stays in the browser spec: navigation-context.js adds /es to the link at runtime.
  ...['', '/nl', '/fr'].map((prefix) => ({
    name: `EU Edison is open in ${prefix || 'English'} location listings`,
    profile: 'eu',
    run() {
      const built = page(`${prefix}/locations`);
      const destination = 'https://www.timemission.com/edison';
      const edison = one(built, `.loc-row[href="${destination}"]`);
      assert.ok(!hasClass(edison, 'is-coming-soon'), 'Edison row is not coming soon');
      assert.match(text(one(built, `.loc-row[href="${destination}"] .loc-status`)), /Now Open|Nu open|Ouvert|Abierto/i);
      const navEdison = one(built, '.location-overlay-left a[data-tm-location-slug="edison"]');
      assert.equal(attr(navEdison, 'href'), destination);
      none(built, '.location-overlay-left a[data-tm-location-slug="edison"] .coming-soon-tag');
    },
  })),
];
