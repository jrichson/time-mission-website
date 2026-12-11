const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { prepareSiteSmoke, REPO_ROOT, waitForLanguageRuntime } = require('./site-helpers');
const pageI18n = require('../../src/data/site/page-i18n.json');
const { LOCATION_ROUTE_ENTRIES } = require('../../functions/_shared/location-route-manifest.mjs');

const missionAltNames = pageI18n._policy.missionNames;
const missionDisplayNames = missionAltNames.map((name) => name.toUpperCase());
const BRUSSELS_SCHOOL_CHECKOUT = 'https://ecom.roller.app/TERMINAL1/timemission/nl-BE/products?code=SCHOOL20';

function localizedHtmlRoutes(locale) {
  const base = path.join(REPO_ROOT, 'dist', locale);
  const files = [];
  const routes = fs.existsSync(path.join(REPO_ROOT, 'dist', `${locale}.html`)) ? ['/'] : [];
  const visit = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(absolute);
      else if (entry.name.endsWith('.html')) files.push(path.relative(base, absolute));
    }
  };
  visit(base);
  routes.push(...files.map(
    (file) => `/${file.replace(/(?:^|\/)index\.html$/, '').replace(/\.html$/, '')}`.replace(/\/$/, '') || '/',
  ));
  return routes.sort();
}

test.skip(process.env.TM_SITE_PROFILE !== 'eu', 'EU artifact smoke coverage');

test.beforeEach(async ({ page }) => {
  await prepareSiteSmoke(page);
});

test('EU leaderboard uses the US-wide default and keeps unavailable European venue context explicit', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/leaderboard?*', route => {
    requests++;
    return route.fulfill({ json: { location: 'global', page: 0, pageSize: 10, totalRecords: 1,
      entries: [{ team: 'Global fixture crew', score: 100, rank: 1, location: 'philadelphia' }] } });
  });
  const board = page.locator('[data-leaderboard]');
  await page.goto('/leaderboard');
  await expect(board.locator('caption')).toContainText('Global · US venues');
  await expect(board.locator('tbody')).toContainText('Global fixture crew');
  await page.goto('/antwerp/leaderboard');
  await expect(board.locator('[role=status]')).toContainText('not available for this venue');
  await expect(board.locator('tbody tr')).toHaveCount(0);
  await page.goto('/antwerp/leaderboard?location=global');
  await expect(board.locator('[data-leaderboard-location]')).toHaveValue('global');
  await expect(board.locator('tbody')).toContainText('Global fixture crew');
  expect(requests).toBe(2);
});

test('round-two Dutch heading emphasis survives static rendering and language updates', async ({ page, request }) => {
  const response = await request.get('/nl/groups/birthdays');
  expect(await response.text()).toContain('<span class="highlight">VERJAARDAGSFEESTJES</span>');
  await page.goto('/nl/groups/birthdays');
  await waitForLanguageRuntime(page, true);
  const emphasis = page.locator('h1 .highlight');
  await expect(emphasis).toHaveText('VERJAARDAGSFEESTJES');
  await page.evaluate(() => window.TMI18n.setLanguage('nl'));
  await expect(emphasis).toHaveText('VERJAARDAGSFEESTJES');
  expect(await emphasis.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('linear-gradient');

  const giftCards = await request.get('/nl/gift-cards');
  expect(await giftCards.text()).toContain('GEEF <span>TIME MISSION</span> CADEAU');
});

test('round-two Dutch group labels survive location selection and reload', async ({ page }) => {
  for (const [route, labels] of [
    // The date-night card's action is its own label ("Double Dates & Groups" in English).
    ['/nl/groups', [...Array(9).fill('Plan je evenement'), 'Dubbele dates & groepen', 'Plan je evenement']],
    ['/nl/groups/birthdays', Array(2).fill('Aanvragen')],
  ]) {
    await page.goto(route);
    await waitForLanguageRuntime(page, true);
    const actions = page.locator('[data-tm-default-label]');
    await expect(actions).toHaveCount(labels.length);
    await expect(actions).toHaveText(labels);
    await page.evaluate(() => window.TM.select('antwerp'));
    await expect(actions).toHaveText(labels);
    await page.reload();
    await waitForLanguageRuntime(page, true);
    await expect(actions).toHaveText(labels);
  }
});

test('round-two Dutch newsletters and reviewed venue content render correctly', async ({ page }) => {
  await page.goto('/nl/about');
  await waitForLanguageRuntime(page, true);
  await expect(page.locator('h1')).toHaveText('DE GAME IS ECHT');
  await expect(page.locator('.newsletter-section h2')).toHaveText('MIS NIETS');
  await expect(page.locator('#newsletter-given-name')).toHaveAttribute('placeholder', 'Voornaam');
  await expect(page.locator('.newsletter-legal')).toHaveText(
    'Door je in te schrijven ga je akkoord met onze algemene voorwaarden en privacyverklaring.',
  );
  await page.goto('/nl/locations');
  await waitForLanguageRuntime(page, true);
  await expect(page.locator('.newsletter-inner > p')).toHaveText(
    'Schrijf je in en ontdek nieuwe missies als eerste. Plus sneak peeks, speciale events, ticketacties en meer.',
  );
  await page.goto('/nl/groups');
  await expect(page.locator('.group-testimonials')).toHaveCount(0);
  await page.goto('/nl/brussels');
  await expect(page.locator('#reviews')).toHaveCount(0);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content', 'Time Mission Brussel is open! 25+ immersive Mission rooms in Terminal 1 in Brussel. Boek nu je missie.',
  );
});

test('Dutch review copy survives reload and Eindhoven content fixes remain visible', async ({ page }) => {
  await page.goto('/nl/eindhoven');
  await waitForLanguageRuntime(page, true);
  await expect(page.locator('#reviews')).toHaveCount(0);
  await expect(page.locator('.stat-minutes')).toHaveText('60–120');
  await expect(page.locator('#pointsCounter')).toHaveCount(0);
  await expect(page.locator('#newsletter')).toBeVisible();
  await expect(page.locator('#newsletter h2')).toHaveText('MIS NIETS');
  await expect(page.locator('#newsletter button[type="submit"]')).toHaveText('Schrijf je in');
  await expect(page.locator('#newsletter-given-name')).toHaveAttribute('placeholder', 'Voornaam');
  await expect(page.locator('.footer-loc-hours')).toContainText('Ma – Di14:00 – 22:00');
  await expect(page.locator('.welcome .section-title')).toHaveText('WAT IS DE MISSIE?');
  await expect(page.locator('.hero-subtitle')).toContainText('Hoe snel, sterk, behendig en slim zijn jullie?');
  await page.reload();
  await waitForLanguageRuntime(page, true);
  await expect(page.locator('.footer-loc-hours')).toContainText('Ma – Di14:00 – 22:00');

  await page.goto('/nl/missions');
  await waitForLanguageRuntime(page, true);
  await expect(page.locator('.missions-title')).toHaveText('De missies 30');
  await expect(page.locator('.mission-availability-note')).toContainText('verschilt per locatie');
  await expect(page.locator('.filter-tab[data-filter="mental"]')).toContainText('Breinbrekers');
  await page.locator('.filter-tab[data-filter="mental"]').click();
  await expect(page.locator('.filter-tab[data-filter="mental"]')).toHaveClass(/active/);
  await expect(page.locator('.portal-card[data-category~="mental"]:visible')).toHaveCount(12);
  await expect(page.locator('.portal-card:not([data-category~="mental"]):visible')).toHaveCount(0);
  await expect(page.locator('.portal-card').filter({ has: page.locator('.portal-title', { hasText: 'LOOKING GLASS' }) }).locator('.portal-desc'))
    .toHaveText('Jullie zijn observatieagenten in een geheime bunker. Jullie doelwit heeft niets door. Speur de beelden af op zoek naar bewijs.');

  await page.goto('/nl/faq');
  await expect(page.locator('.faq-question').filter({ hasText: /militair|military/i })).toHaveCount(0);
});

test('short laptop viewports keep the hero buttons inside the hero', async ({ page }) => {
  for (const viewport of [{ width: 1280, height: 600 }, { width: 1366, height: 650 }]) {
    await page.setViewportSize(viewport);
    for (const route of ['/nl', '/nl/eindhoven', '/nl/antwerp']) {
      await page.goto(route);
      await waitForLanguageRuntime(page, true);
      // The redesign shows no scroll cue; the hero buttons must still sit inside the hero.
      await expect(page.locator('.hero .hero-scroll')).toBeHidden();
      const hero = await page.locator('.hero').boundingBox();
      const buttons = await page.locator('.hero-cta').boundingBox();
      expect(buttons.y + buttons.height, `${route} at ${viewport.width}x${viewport.height}`)
        .toBeLessThanOrEqual(hero.y + hero.height);
    }
  }
});

test('EU artifact exposes its identity and isolated location data', async ({ page }) => {
  const markerResponse = await page.request.get('/data/site-profile.json');
  expect(markerResponse.ok()).toBe(true);
  expect(await markerResponse.json()).toMatchObject({
    profile: 'eu',
    origin: 'https://www.timemission.eu',
    pagesProject: 'time-mission-website-eu',
    locales: ['en', 'nl', 'fr', 'es'],
    deploymentReady: expect.any(Boolean),
  });

  const locationsResponse = await page.request.get('/data/locations.json');
  const locations = (await locationsResponse.json()).locations;
  const houston = locations.find((location) => location.slug === 'houston');
  const antwerp = locations.find((location) => location.slug === 'antwerp');

  expect(houston).toMatchObject({
    externalUrl: 'https://www.timemission.com/houston',
    bookingUrl: '',
  });
  expect(houston.pagePath).toBeUndefined();
  expect(houston.groupFormUrls).toBeUndefined();
  expect(antwerp.pagePath).toBe('/antwerp');
  expect(antwerp.externalUrl).toBeUndefined();
});

test('Eindhoven publishes its local phone number with an international dial target', async ({ page }) => {
  await page.goto('/eindhoven');

  const phone = page.locator('.footer-loc-phone');
  await expect(phone).toHaveText('+31 (0)40 808 3636');
  await expect(phone).toHaveAttribute('href', 'tel:+31408083636');
  await expect(page.locator('.footer-loc-phone-note')).toBeHidden();

  await page.goto('/contact?location=eindhoven');
  await expect(page.locator('[data-location-contact-phone]')).toHaveText('+31 (0)40 808 3636');
  await expect(page.locator('[data-location-contact-phone]')).toHaveAttribute('href', 'tel:+31408083636');
});

test('Brussels publishes its local phone and email contact details', async ({ page }) => {
  await page.goto('/brussels');

  const phone = page.locator('.footer-loc-phone');
  await expect(phone).toHaveText('+32 (0) 479 66 09 32');
  await expect(phone).toHaveAttribute('href', 'tel:+32479660932');
  await expect(page.locator('.footer-loc-phone-note')).toBeHidden();

  await page.goto('/contact?location=brussels');
  await expect(page.locator('[data-location-contact-phone]')).toHaveText('+32 (0) 479 66 09 32');
  await expect(page.locator('[data-location-contact-phone]')).toHaveAttribute('href', 'tel:+32479660932');
  await expect(page.locator('[data-location-contact-email]')).toHaveText('brussels@timemission.com');
  await expect(page.locator('[data-location-contact-email]')).toHaveAttribute(
    'href',
    'mailto:brussels@timemission.com',
  );
});

test('Brussels back-to-school page publishes the weekday offer and localized SCHOOL20 checkout', async ({ page }) => {
  await page.route('https://ecom.roller.app/**', async (route) => {
    await route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Roller progressive checkout</title>',
    });
  });
  await page.goto('/brussels/back-to-school-sale');

  await expect(page).toHaveTitle('20% Off Back to School Sale | Time Mission Brussels');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/20% Off\s+Back to School Sale/i);
  await expect(page.locator('.tm-promo-landing__copy')).toContainText(
    'Get 20% OFF missions at Time Mission Brussels on weekdays, Wednesday through Friday.',
  );
  const promoCta = page.locator('.tm-promo-landing__cta');
  await expect(promoCta).toHaveAttribute('href', BRUSSELS_SCHOOL_CHECKOUT);
  await expect(promoCta).not.toHaveAttribute('data-tm-booking-trigger', '');
  await expect(promoCta).not.toHaveAttribute('data-tm-booking-presentation', 'roller');
  await expect(promoCta).not.toHaveAttribute('data-tm-booking-url', BRUSSELS_SCHOOL_CHECKOUT);
  await Promise.all([
    page.waitForURL(BRUSSELS_SCHOOL_CHECKOUT),
    promoCta.click(),
  ]);
  await expect(page).toHaveTitle('Roller progressive checkout');

  await page.goto('/nl/brussels/back-to-school-sale');
  await expect(page).toHaveTitle('20% korting voor de back-to-schoolactie | Time Mission Brussel');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/20% korting\s+Back-to-schoolactie/i);
  await expect(page.locator('.tm-promo-landing__copy')).toContainText(
    'Krijg 20% korting op missies bij Time Mission Brussel op weekdagen, van woensdag tot en met vrijdag.',
  );
  await expect(page.locator('.tm-promo-landing__copy')).toContainText('SCHOOL20');
});

test('Brussels Late Night Special page books the robot cocktail offer on Roller', async ({ page }) => {
  const checkout = 'https://ecom.roller.app/terminal1/timemission/en/product/1435277';
  await page.route('https://ecom.roller.app/**', async (route) => {
    await route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Roller progressive checkout</title>',
    });
  });
  await page.goto('/brussels/late-night-special');

  await expect(page).toHaveTitle('Late Night Special | Time Mission Brussels');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Your Night Out,\s+Upgraded/i);
  await expect(page.locator('.tm-promo-landing__copy')).toContainText('90 minutes + a robot-made cocktail. €31.99 per person.');
  await expect(page.locator('.tm-promo-landing__copy')).not.toContainText('use code');
  const promoCta = page.locator('.tm-promo-landing__cta');
  await expect(promoCta).toHaveText(/Book Your Night/);
  await expect(promoCta).toHaveAttribute('href', checkout);
  await expect(promoCta).not.toHaveAttribute('data-tm-booking-trigger', '');
  await Promise.all([
    page.waitForURL(checkout),
    promoCta.click(),
  ]);
  await expect(page).toHaveTitle('Roller progressive checkout');

  await page.goto('/fr/brussels/late-night-special');
  await expect(page).toHaveTitle('Spécial soirée | Time Mission Bruxelles');
  await expect(page.locator('.tm-promo-landing__cta')).toHaveText(/Réservez votre soirée/);
  await expect(page.locator('.tm-promo-landing__cta'))
    .toHaveAttribute('href', 'https://ecom.roller.app/terminal1/timemission/fr/product/1435277');

  await page.goto('/nl/brussels/late-night-special');
  await expect(page.locator('.tm-promo-landing__copy')).toContainText('25+ interactieve Mission rooms');
  await expect(page.locator('.tm-promo-landing__cta'))
    .toHaveAttribute('href', 'https://ecom.roller.app/terminal1/timemission/nl/product/1435277');
});

test('wide animated announcement ticker remains populated across the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 2048, height: 900 });
  await page.goto('/');

  const tickerTrack = page.locator('.ticker-track');
  await expect(tickerTrack).not.toHaveClass(/ticker-track--static/);

  const measureLargestGap = () => page.locator('.ticker-item').evaluateAll((items) => {
    const viewportWidth = window.innerWidth;
    const centers = items
      .map((item) => {
        const bounds = item.getBoundingClientRect();
        return (bounds.left + bounds.right) / 2;
      })
      .filter((center) => center >= 0 && center <= viewportWidth)
      .sort((left, right) => left - right);
    const points = [0, ...centers, viewportWidth];
    return Math.max(...points.slice(1).map((point, index) => point - points[index]));
  });

  expect(await measureLargestGap()).toBeLessThanOrEqual(600);
  await page.waitForTimeout(2_000);
  expect(await measureLargestGap()).toBeLessThanOrEqual(600);
});

test('Dutch venue route is server localized with reciprocal SEO metadata', async ({ page }) => {
  await page.goto('/nl/antwerp');

  await expect(page.locator('html')).toHaveAttribute('lang', 'nl-BE');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://www.timemission.eu/nl/antwerp',
  );
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
    'href',
    'https://www.timemission.eu/antwerp',
  );
  await expect(page.locator('link[rel="alternate"][hreflang="fr-BE"]')).toHaveAttribute(
    'href',
    'https://www.timemission.eu/fr/antwerp',
  );
  await expect(page.locator('[data-i18n="nav.about"]').first()).toHaveText('Over ons');
  await expect(page.locator('[data-i18n="nav.bookNow"]').first()).toContainText('Boek nu');

  const structuredData = await page.locator('script[type="application/ld+json"]')
    .allTextContents();
  const serializedStructuredData = structuredData.join('\n');
  expect(serializedStructuredData).toContain('https://www.timemission.eu/nl/antwerp');
  expect(serializedStructuredData).not.toContain('https://www.timemission.eu/nl/nl');
  expect(serializedStructuredData).not.toContain('https://www.timemission.eu/nlassets');
});

test('localized EU routes translate page-owned body copy and metadata', async ({ page }) => {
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
    await page.goto(route.path);
    await expect(page).toHaveTitle(route.title);
    await expect(page.locator('main h1').first()).toHaveText(route.heading);
    await expect(page.locator(route.copySelector).first()).toContainText(route.copy);
    await expect(page.locator(route.copySelector).first()).not.toContainText(route.english);
  }
});

test('localized EU mission names and image labels remain in English', async ({ page }) => {
  expect(missionDisplayNames).toHaveLength(30);
  expect(missionAltNames).toHaveLength(30);

  for (const locale of ['nl', 'fr', 'es']) {
    await page.goto(`/${locale}/missions`);
    await expect(page.locator('.portal-title')).toHaveCount(30);
    expect(await page.locator('.portal-title').allTextContents()).toEqual(missionDisplayNames);
    expect(await page.locator('.portal-card img').evaluateAll(
      (images) => images.map((image) => image.getAttribute('alt')),
    )).toEqual(missionAltNames);
  }
});

// Read lazily: Playwright loads this file for US runs too, where dist/nl does not exist.
const nlRoutes = () => localizedHtmlRoutes('nl');

test('every EU language publishes the same localized routes', () => {
  // Venue-prefixed copies of shared pages (e.g. /nl/eindhoven/faq) are rendered too.
  const venuePaths = LOCATION_ROUTE_ENTRIES.filter((entry) => !entry.externalUrl).map((entry) => entry.canonicalPath);
  const isVenueCopy = (route) => venuePaths.some((venue) => (
    route.startsWith(`${venue}/`) && nlRoutes().includes(route.slice(venue.length))
  ));
  const sharedRoutes = nlRoutes().filter((route) => !isVenueCopy(route));
  expect(sharedRoutes).toHaveLength(45);
  expect(sharedRoutes).toContain('/leaderboard');
  expect(nlRoutes().length).toBeGreaterThan(sharedRoutes.length);
  for (const locale of ['fr', 'es']) expect(localizedHtmlRoutes(locale)).toEqual(nlRoutes());
});

// One test per language, run on separate workers (the rest of this file stays serial).
test.describe('localized EU routes', () => {
  test.describe.configure({ mode: 'parallel' });

  for (const locale of ['nl', 'fr', 'es']) {
    test(`every localized EU route renders in ${locale}`, async ({ page }) => {
      // GitHub's macOS runners take several times longer than a local machine.
      test.setTimeout(process.env.CI ? 600_000 : 180_000);
      for (const route of nlRoutes()) {
        const localizedPath = `/${locale}${route === '/' ? '' : route}`;
        const response = await page.goto(localizedPath, { waitUntil: 'domcontentloaded' });
        expect(response?.ok(), localizedPath).toBe(true);
        const rendered = await page.evaluate(() => ({
          lang: document.documentElement.lang,
          mainText: document.querySelector('main')?.innerText.trim() || '',
        }));
        expect(rendered.lang, localizedPath).toMatch(new RegExp(`^${locale}(?:-|$)`, 'i'));
        expect(rendered.mainText.length, localizedPath).toBeGreaterThan(0);
      }
    });
  }
});

test('localized runtime writers preserve language after interaction', async ({ page }) => {
  await page.goto('/nl/gift-cards');
  await page.evaluate(() => window.TMI18n.ready);

  await expect(page.locator('.skip-link')).toHaveText('Ga naar de hoofdinhoud');
  await expect(page.locator('#locationDropdown')).toHaveAttribute('aria-label', 'Kies je locatie');
  await expect(page.locator('.location-dropdown-close')).toHaveAttribute('aria-label', 'Locatiekiezer sluiten');
  await expect(page.locator('.location-group[data-location-region="europe"] a[data-tm-location-slug="antwerp"] > span').first())
    .toHaveText('België – Antwerpen');
  await expect(page.locator('.location-overlay-copyright [data-i18n="footer.rights"]'))
    .toHaveText('Alle rechten voorbehouden.');
  await expect(page.locator('#ticketLocation option[value="antwerp"]'))
    .toHaveText('België – Antwerpen');
  await expect(page.locator('#ticketLocation option[value="eindhoven"]'))
    .toHaveText('Nederland – Eindhoven');
  await expect(page.locator('[data-gift-card-location-answer]'))
    .toContainText('Cadeaubonnen gelden per locatie.');

  await page.evaluate(() => window.TM.select('antwerp'));
  await expect(page.locator('[data-gift-card-location-answer]'))
    .toContainText('Voor Antwerpen zijn nog geen cadeaubonnen beschikbaar.');
  await expect(page.locator('#giftCardLocationHint'))
    .toContainText('Cadeaubonnen zijn nog niet beschikbaar voor Antwerpen');
  await expect(page.locator('#giftCardLocationText')).toHaveText('Antwerpen');

  await page.goto('/fr/donation');
  await page.evaluate(() => window.TMI18n.ready);
  await page.evaluate(() => window.TM.select('antwerp'));
  await expect(page.locator('.btn-donation').first())
    .toHaveText('Formulaire de demande de don bientôt disponible');
  await expect(page.locator('#donationLocationHint'))
    .toContainText("Le formulaire de demande de don en ligne n'est pas encore disponible pour Anvers");
});

test('selected EU language persists across location and FAQ navigation', async ({ page, isMobile }) => {
  for (const locale of ['nl', 'fr', 'es']) {
    await page.goto('/eindhoven');
    await waitForLanguageRuntime(page, true);

    if (isMobile) await page.locator('#utilityLocationName').click();
    const languageSwitcher = page.locator(isMobile ? '.language-switcher--overlay' : '.language-switcher--desktop');
    await languageSwitcher.locator('.language-menu-btn').click();
    await languageSwitcher.locator(`[data-language-option="${locale}"]`).click();

    await expect(page).toHaveURL(new RegExp(`/${locale}/eindhoven/?$`));
    await waitForLanguageRuntime(page, true);
    await expect(page.locator('html')).toHaveAttribute('lang', new RegExp(`^${locale}(?:-|$)`, 'i'));
    await expect.poll(() => page.evaluate(() => window.TMI18n.getLanguage())).toBe(locale);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('tm_language'))).toBe(locale);

    if (isMobile) {
      await page.locator('.nav-menu-btn').click();
      await page.locator('#mobileMenu > .mobile-menu-links > li > a[data-i18n="nav.faq"]').click();
    } else {
      await page.locator('.nav-links > li > a[data-i18n="nav.faq"]').click();
    }
    await expect(page).toHaveURL(new RegExp(`/${locale}/eindhoven/faq/?$`));
    await page.reload();
    await waitForLanguageRuntime(page, true);
    await expect.poll(() => page.evaluate(() => window.TM.current?.slug)).toBe('eindhoven');
    await expect(page.locator('html')).toHaveAttribute('lang', new RegExp(`^${locale}(?:-|$)`, 'i'));

    await page.locator('#utilityLocationName').click();
    const brussels = page.locator('#locationDropdown a[data-tm-location-slug="brussels"]');
    await expect(brussels).toHaveAttribute('href', `/${locale}/brussels/faq`);
    // The picker opens on the list of countries and states: open Brussels' area first.
    if (!(await brussels.isVisible())) {
      const area = await brussels.evaluate((el) => el.closest('[data-location-area]')?.getAttribute('data-location-area'));
      await page.locator(`#locationDropdown [data-location-area-target="${area}"]`).click();
    }
    await brussels.click();
    if (isMobile) {
      // Phones: the first tap opens the venue's details under its row, the second selects it.
      await expect(brussels).toHaveClass(/is-expanded/);
      await brussels.click();
    }

    await expect(page).toHaveURL(new RegExp(`/${locale}/brussels/faq/?$`));
    await waitForLanguageRuntime(page, true);
    await expect.poll(() => page.evaluate(() => window.TM.current?.slug)).toBe('brussels');
    await expect(page.locator('html')).toHaveAttribute('lang', new RegExp(`^${locale}(?:-|$)`, 'i'));
    await expect.poll(() => page.evaluate(() => window.TMI18n.getLanguage())).toBe(locale);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('tm_language'))).toBe(locale);
    await expect.poll(() => page.locator('[data-language-select]').evaluateAll(
      (selects) => selects.every((select) => select.value === document.documentElement.dataset.tmLanguage),
    )).toBe(true);

    if (isMobile) {
      await page.locator('.nav-menu-btn').click();
      await page.locator('#mobileMenu > .mobile-menu-links > li > a[data-i18n="nav.faq"]').click();
    } else {
      await page.locator('.nav-links > li > a[data-i18n="nav.faq"]').click();
    }

    await expect(page).toHaveURL(new RegExp(`/${locale}/brussels/faq/?$`));
    await waitForLanguageRuntime(page);
    await expect(page.locator('html')).toHaveAttribute('lang', new RegExp(`^${locale}(?:-|$)`, 'i'));
    await expect.poll(() => page.evaluate(() => window.TMI18n.getLanguage())).toBe(locale);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('tm_language'))).toBe(locale);
  }
});

test('localized EU routes translate their announcement and footer chrome', async ({ page }) => {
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
    await page.goto(route.path);

    if (route.tickerKey) {
      await expect(page.locator(`[data-i18n="${route.tickerKey}"]`).first()).toHaveText(route.ticker);
      if (route.tickerHref) {
        await expect(page.locator('.ticker-link').first()).toHaveAttribute('href', route.tickerHref);
        await expect(page.locator('[data-i18n="ticker.learnMore"]').first()).toHaveText(route.tickerLink);
      }
    } else {
      await expect(page.locator('.ticker-item').first()).toContainText(route.ticker);
      await expect(page.locator('.ticker-link').first()).toHaveAttribute('href', route.tickerHref);
    }
    await expect(page.locator('.footer-locations-title')).toHaveText(route.city);
    await expect(page.locator('.footer-brand p')).toHaveText(route.tagline);
    await expect(page.locator('.footer-title[data-i18n="footer.explore"]')).toHaveText(route.explore);
    await expect(page.locator('.footer-loc-label').first()).toHaveText(route.address);
    await expect(page.locator('.footer-loc-hours-summary')).toContainText(route.hours);
    await expect(page.locator('.footer-loc-map')).toHaveText(route.directions);
    await expect(page.locator('.footer-loc-change')).toHaveText(route.changeLocation);
    await expect(page.locator('.footer-copyright [data-i18n="footer.rights"]')).toHaveText(route.rights);
    await expect(page.locator('.footer-developer-credit [data-i18n="footer.developedBy"]')).toHaveText(route.developedBy);
    await expect(page.locator('.footer-developer-credit a'))
      .toHaveAttribute('href', 'https://compatible.dev/');
    await expect(page.locator('.footer-developer-credit a')).toHaveText('Compatible Dev');
    await expect(page.locator('[data-cc="show-preferencesModal"]')).toHaveText(route.cookiePreferences);
    if (route.firstDay) {
      await expect(page.locator('.footer-hours-row').first().locator('span').first()).toHaveText(new RegExp('^' + route.firstDay + '\\b'));
    }
    if (route.status) {
      await expect(page.locator('.footer-hours-row--note span').last()).toHaveText(route.status);
    }

    const layout = await page.locator('.footer').evaluate((footer) => ({
      clientWidth: footer.clientWidth,
      scrollWidth: footer.scrollWidth,
      viewportWidth: window.innerWidth,
    }));
    expect(layout.clientWidth).toBeLessThanOrEqual(layout.viewportWidth);
    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
  }
});

test('Brussels location ticker follows runtime language changes', async ({ page }) => {
  await page.goto('/brussels');
  await page.evaluate(() => window.TMI18n.ready);

  const tickerCopy = page.locator('[data-i18n="ticker.location.brussels"]').first();

  for (const expected of [
    { locale: 'fr', copy: 'SPÉCIAL SOIRÉE 🍸 – JEU - SAM' },
    { locale: 'nl', copy: 'LATE NIGHT SPECIAL 🍸 – DO - ZA' },
    { locale: 'es', copy: 'ESPECIAL NOCTURNO 🍸 – JUE - SÁB' },
  ]) {
    await page.evaluate((locale) => window.TMI18n.setLanguage(locale), expected.locale);
    await expect(tickerCopy).toHaveText(expected.copy);
  }
});

test('browser language produces a suggestion instead of a forced redirect', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'language', { configurable: true, get: () => 'nl-NL' });
    Object.defineProperty(navigator, 'languages', { configurable: true, get: () => ['nl-NL', 'en'] });
  });

  await page.goto('/antwerp');

  await expect(page).toHaveURL(/\/antwerp$/);
  const suggestion = page.locator('[data-language-suggestion]');
  await expect(suggestion).toBeVisible();
  await expect(suggestion).toHaveAttribute('lang', 'nl');
  await expect(suggestion.locator('[data-language-suggestion-copy]'))
    .toHaveText('Deze site in het Nederlands bekijken?');
  const action = suggestion.locator('[data-language-suggestion-link]');
  await expect(action).toHaveText('Bekijk in het Nederlands');
  await expect(action).toHaveAttribute('href', /\/nl\/antwerp$/);

  const layout = await suggestion.evaluate((element) => {
    const card = element.getBoundingClientRect();
    const copy = element.querySelector('[data-language-suggestion-copy]').getBoundingClientRect();
    const link = element.querySelector('[data-language-suggestion-link]').getBoundingClientRect();
    return {
      card: { bottom: card.bottom, left: card.left, right: card.right, top: card.top },
      copyBottom: copy.bottom,
      linkTop: link.top,
      viewportHeight: window.innerHeight,
      viewportWidth: window.innerWidth,
    };
  });
  expect(layout.card.left).toBeGreaterThanOrEqual(0);
  expect(layout.card.right).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.card.top).toBeGreaterThanOrEqual(0);
  expect(layout.card.bottom).toBeLessThanOrEqual(layout.viewportHeight);
  if (layout.viewportWidth <= 768) {
    const bookingButton = page.locator('.mobile-book-bar .mobile-book-btn');
    await expect(bookingButton).toBeVisible();
    const bookingBounds = await bookingButton.boundingBox();
    expect(bookingBounds.width).toBeGreaterThanOrEqual(44);
    expect(bookingBounds.height).toBeGreaterThanOrEqual(44);
    expect(layout.card.bottom).toBeLessThanOrEqual(bookingBounds.y);
  }
  if (layout.viewportWidth <= 480) {
    expect(layout.linkTop).toBeGreaterThanOrEqual(layout.copyBottom - 1);
  }
});

test('EU navigation lists Europe before the United States', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('.location-overlay-left .location-group').first())
    .toHaveAttribute('data-location-region', 'europe');
  await expect(page.locator('.footer-locations-dropdown .footer-location-group').first())
    .toHaveAttribute('data-location-region', 'europe');

  const overlayOrder = await page.locator('.location-overlay-left .location-group')
    .evaluateAll((groups) => groups.map((group) => group.getAttribute('data-location-region')));
  const footerOrder = await page.locator('.footer-locations-dropdown .footer-location-group')
    .evaluateAll((groups) => groups.map((group) => group.getAttribute('data-location-region')));
  expect(overlayOrder).toEqual(['europe', 'us']);
  expect(footerOrder).toEqual(['europe', 'us']);

  const europeGroup = page.locator('.location-overlay-left .location-group[data-location-region="europe"]');
  const usGroup = page.locator('.location-overlay-left .location-group[data-location-region="us"]');
  await expect(europeGroup.locator('a[data-tm-location-slug="brussels"] .coming-soon-tag'))
    .toHaveCount(0);
  await expect(europeGroup.locator('a[data-tm-location-slug="eindhoven"] .coming-soon-tag'))
    .toHaveText('NOW OPEN');
  await expect(europeGroup.locator('a[data-tm-location-slug="eindhoven"]')).toHaveClass(/location-open-now/);
  // Mission Rewards logins exist for US venues only, so the EU site has no account menu.
  await expect(page.locator('#utilityAccountBtn')).toHaveCount(0);

  // Dallas is open now, so it carries no tag, the same as on the US site.
  const dallas = usGroup.locator('a[data-tm-location-slug="dallas"]');
  await expect(dallas.locator('.coming-soon-tag')).toHaveCount(0);
  await expect(dallas).toHaveClass(/location-open-now/);
  await expect(dallas).toHaveAttribute('href', 'https://www.timemission.com/dallas');
  await expect(usGroup.locator('.coming-soon-tag')).toHaveCount(3);
  for (const slug of ['nashville', 'boston', 'scottsdale']) {
    const location = usGroup.locator(`a[data-tm-location-slug="${slug}"]`);
    await expect(location.locator('.coming-soon-tag')).toHaveText('Coming Soon');
    await expect(location).toHaveAttribute('href', `https://www.timemission.com/${slug}`);
    await expect(location).toHaveAttribute('data-tm-external-location', 'true');
  }

  await page.goto('/locations');
  await expect(page.locator('.locations-list .loc-group').first())
    .toHaveAttribute('data-location-region', 'europe');
  await expect(page.locator('.loc-row[href="/eindhoven"] .loc-state')).toHaveText('NL');
  await expect(page.locator('.loc-row.is-coming-soon .loc-coming-soon-tag')).toHaveCount(0);

  await page.goto('/contact');
  await expect(page.locator('#location optgroup').first()).toHaveAttribute('label', 'Europe');
  await expect(page.locator('.general-contact a[href^="mailto:"]')).toHaveText('info@timemission.eu');
  for (const [location, email] of Object.entries({
    antwerp: 'antwerp@experience-factory.com',
    brussels: 'brussels@timemission.com',
    eindhoven: 'eindhoven@timemission.nl',
  })) {
    await page.locator('#location').selectOption(location);
    await expect(page.locator('[data-location-contact-email]')).toHaveText(email);
    await expect(page.locator('[data-location-contact-email]')).toHaveAttribute('href', `mailto:${email}`);
  }

  await page.goto('/');
  const ticketValues = await page.locator('#ticketLocation option:not([value=""])')
    .evaluateAll((options) => options.slice(0, 3).map((option) => option.value));
  expect(ticketValues).toEqual(['antwerp', 'brussels', 'eindhoven']);
  await expect(page.locator('.testimonial-card')).toHaveCount(0);
});

test('EU contact form lists only EU locations', async ({ page }) => {
  await page.goto('/contact');

  const contactLocationGroups = page.locator('#location optgroup');
  await expect(contactLocationGroups).toHaveCount(1);
  await expect(contactLocationGroups.first()).toHaveAttribute('label', 'Europe');
  const contactLocationValues = await page.locator('#location option:not([value=""])')
    .evaluateAll((options) => options.map((option) => option.value));
  expect(contactLocationValues).toEqual(['antwerp', 'brussels', 'eindhoven', 'general']);

  await page.goto('/nl/contact');
  await expect(page.locator('#location optgroup')).toHaveAttribute('label', 'Europa');
  await expect(page.locator('[data-location-contact-empty]'))
    .toHaveText('Kies een locatie in het formulier om de contactgegevens te zien.');
  await page.locator('#location').selectOption('general');
  const generalContact = page.locator('[data-location-contact-general]');
  await expect(generalContact).toBeVisible();
  await expect(generalContact.locator('h3')).toHaveText('Algemene vragen');
  await expect(generalContact.locator('a[href="/nl/locations"]')).toHaveText('Bekijk alle locaties');

  await page.goto('/nl/about');
  await page.goto('/nl/contact#location=antwerp');
  await expect(page.locator('#location')).toHaveValue('antwerp');
  await expect(page).toHaveURL(/\/nl\/contact$/);
});

test('EU consent starts denied and GTM is not requested before opt-in', async ({ page }) => {
  const gtmRequests = [];
  page.on('request', (request) => {
    if (request.url().includes('googletagmanager.com/gtm.js')) gtmRequests.push(request.url());
  });

  await page.goto('/');
  const consent = await page.evaluate(() => ({
    profile: window.__TM_TAGGING_CONFIG__?.consent_profile,
    state: window.__TM_CONSENT_STATE__,
  }));

  expect(consent.profile).toBe('eu_strict');
  expect(consent.state).toMatchObject({
    ad_storage: 'denied',
    analytics_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  expect(gtmRequests).toEqual([]);
});

test('EU attribution is not persisted until consent is granted', async ({ page }) => {
  await page.goto('/faq?utm_source=google&utm_campaign=spring');
  await page.waitForFunction(() => typeof window.TMConsent === 'object');
  expect(await page.evaluate(() => localStorage.getItem('tm_attribution_v1'))).toBeNull();

  await page.evaluate(() => {
    window.TMConsent.update({ ad_storage: 'granted' });
  });
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tm_attribution_v1')))
    .not.toBeNull();
});

test('EU keeps the built-in photos and loads the Instagram feed only after marketing consent', async ({ page }) => {
  const feedRequests = [];
  await page.route('https://feeds.behold.so/**', async (route) => {
    feedRequests.push(route.request().url());
    await route.fulfill({
      json: {
        followersCount: 12000,
        posts: [{
          permalink: 'https://www.instagram.com/p/consent-test/',
          mediaType: 'IMAGE',
          prunedCaption: 'Consent test post',
          sizes: { medium: { mediaUrl: 'https://scontent.cdninstagram.com/consent-test.jpg', width: 640, height: 640 } },
        }],
      },
    });
  });
  await page.route('https://scontent.cdninstagram.com/**', (route) => route.fulfill({ status: 204, body: '' }));

  await page.goto('/');
  await page.waitForFunction(() => typeof window.TMConsent === 'object');
  const grid = page.locator('[data-social-feed]');
  await expect(grid).toBeAttached();
  await grid.scrollIntoViewIfNeeded();
  // No cookie choice yet: no third-party feed request, and the built-in photos stay.
  await page.waitForTimeout(500);
  expect(feedRequests).toEqual([]);
  await expect(grid).not.toHaveClass(/is-live/);
  expect(await grid.locator('img').count()).toBeGreaterThan(0);

  // Analytics consent alone is not enough.
  await page.evaluate(() => window.TMConsent.update({ analytics_storage: 'granted' }));
  await page.waitForTimeout(300);
  expect(feedRequests).toEqual([]);

  // Marketing consent loads the feed without a reload.
  await page.evaluate(() => window.TMConsent.update({ ad_storage: 'granted' }));
  await expect(grid).toHaveClass(/is-live/);
  expect(feedRequests).toHaveLength(1);
});

test('the cookie bar fits the screen in Dutch and gives way to the booking bar after a choice', async ({ page, isMobile }) => {
  // The consent library hides its banner from automated browsers; look like a visitor.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
  });
  await page.goto('/nl/eindhoven');
  const bar = page.locator('#cc-main .cm');
  await expect(bar).toBeVisible({ timeout: 15000 });

  const viewport = page.viewportSize();
  const accept = bar.locator('.cm__btn[data-role="all"]');
  const reject = bar.locator('.cm__btn[data-role="necessary"]');
  const settings = bar.locator('.cm__btn[data-role="show"]');
  for (const button of [accept, reject, settings]) {
    const box = await button.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  // Accept and Reject stay the same size, so neither choice is nudged.
  const acceptBox = await accept.boundingBox();
  const rejectBox = await reject.boundingBox();
  expect(Math.abs(acceptBox.height - rejectBox.height)).toBeLessThanOrEqual(1);
  if (isMobile) expect(Math.abs(acceptBox.width - rejectBox.width)).toBeLessThanOrEqual(2);
  // The message must not run under the buttons.
  const text = await bar.locator('.cm__desc').boundingBox();
  const overlaps = text.x < acceptBox.x + acceptBox.width && acceptBox.x < text.x + text.width
    && text.y < acceptBox.y + acceptBox.height && acceptBox.y < text.y + text.height;
  expect(overlaps).toBe(false);

  await reject.click();
  await expect(bar).toBeHidden();
  if (isMobile) {
    const book = page.locator('.mobile-book-btn');
    await expect(book).toBeVisible();
    await book.click({ trial: true });
  }
});

test('US venue HTML and form artifacts are absent from the EU package', async () => {
  const missingPaths = [
    'houston.html',
    'houston/spinandscore/rules.html',
    'nl/houston.html',
    'groups/inquire/manassas/default.html',
    'group-form-thank-you/manassas/default.html',
  ];
  for (const relPath of missingPaths) {
    expect(fs.existsSync(path.join(REPO_ROOT, 'dist', relPath)), relPath).toBe(false);
  }

  const redirects = fs.readFileSync(path.join(REPO_ROOT, 'dist', '_redirects'), 'utf8');
  expect(redirects).toContain(
    '/houston/spinandscore/rules https://www.timemission.com/houston/spinandscore/rules 301',
  );
  expect(redirects).toContain('/nl/houston https://www.timemission.com/houston 301');
});

test('EU sends the US-only Creator Program page to timemission.com', async () => {
  for (const relPath of ['creators.html', 'nl/creators.html', 'philadelphia/creators.html', 'houston/holiday-party.html']) {
    expect(fs.existsSync(path.join(REPO_ROOT, 'dist', relPath)), relPath).toBe(false);
  }
  const redirects = fs.readFileSync(path.join(REPO_ROOT, 'dist', '_redirects'), 'utf8');
  expect(redirects).toContain('/creators https://www.timemission.com/creators 301');
  expect(redirects).toContain('/es/creators https://www.timemission.com/es/creators 301');
  expect(fs.readFileSync(path.join(REPO_ROOT, 'dist', 'sitemap.xml'), 'utf8')).not.toContain('/creators');
});

for (const prefix of ['', '/nl', '/fr', '/es']) {
  test(`EU Edison is open in ${prefix || 'English'} location listings`, async ({ page }) => {
    await page.goto(`${prefix}/locations`);
    await waitForLanguageRuntime(page);
    const destination = `https://www.timemission.com${prefix === '/es' ? '/es' : ''}/edison`;
    const edison = page.locator(`.loc-row[href="${destination}"]`);
    await expect(edison).toHaveCount(1);
    await expect(edison).not.toHaveClass(/is-coming-soon/);
    await expect(edison.locator('.loc-status')).toHaveText(/Now Open|Nu open|Ouvert|Abierto/i);
    const navEdison = page.locator('.location-overlay-left a[data-tm-location-slug="edison"]');
    await expect(navEdison).toHaveAttribute('href', destination);
    await expect(navEdison.locator('.coming-soon-tag')).toHaveCount(0);
  });
}


for (const cta of ['.nav-right .btn-tickets', '.hero-cta a.btn-primary']) {
  // iDEAL payments fail inside the Roller overlay, so Book Now opens the checkout page itself.
  test(`Eindhoven ${cta} opens the Roller checkout page`, async ({ page, context, isMobile }) => {
    const checkout = 'https://ecom.roller.app/timemissioneindhoven/onlinecheckout/en/products';
    await context.route('https://ecom.roller.app/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>Roller</title>' }));
    await page.goto('/eindhoven?code=OPEN50');
    await page.evaluate(async () => { await window.TM.ready; });
    await expect(page).toHaveTitle('Time Mission Eindhoven | Now Open!');
    await expect(page.locator('.ticker-bar').first()).toContainText('EINDHOVEN NOW OPEN!');
    await expect(page.locator('.nav-right .btn-tickets')).toHaveText('Book Now');
    await expect(page.locator('.hero-cta a.btn-primary')).toHaveText('Tickets');
    await expect(page.locator('.hero-cta a.btn-primary')).toHaveAttribute('href', `${checkout}?code=OPEN50`);
    await expect(page.locator('[data-tm-klaviyo-form-trigger], [data-tm-form-name="eindhoven_signup"]')).toHaveCount(0);
    await expect(page.locator('script[src*="guest-agent"]')).toHaveCount(0);
    const languageSuggestion = page.locator('[data-language-suggestion]');
    if (await languageSuggestion.isVisible()) {
      await languageSuggestion.locator('[data-language-suggestion-dismiss]').click();
    }
    // Phones use the fixed booking bar in place of the hero action.
    const checkoutCta = page.locator(isMobile && cta === '.hero-cta a.btn-primary'
      ? '.mobile-book-bar .mobile-book-btn' : cta).first();

    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      checkoutCta.click(),
    ]);
    await popup.waitForURL(`${checkout}?code=OPEN50`);
    await popup.waitForLoadState('domcontentloaded');
    const opened = new URL(popup.url());
    expect(opened.origin + opened.pathname).toBe(checkout);
    expect(opened.searchParams.get('code')).toBe('OPEN50');
    await expect(page.locator('#roller-checkout[data-checkout]')).toHaveCount(0);
  });

  test(`Dutch Eindhoven ${cta} opens the Dutch Roller checkout`, async ({ page, context, isMobile }) => {
    await context.route('https://ecom.roller.app/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>Roller</title>' }));
    await page.goto('/nl/eindhoven');
    await page.evaluate(async () => { await window.TM.ready; });
    await expect(page.locator('.nav-right .btn-tickets')).toHaveText('Boek nu');
    await expect(page.locator('.hero-cta a.btn-primary')).toHaveText('Tickets');
    // The link itself must point at the Dutch checkout so copying or opening it in a new tab works.
    await expect(page.locator(cta).first())
      .toHaveAttribute('href', 'https://ecom.roller.app/timemissioneindhoven/onlinecheckout/nl/products');
    const checkoutCta = page.locator(isMobile && cta === '.hero-cta a.btn-primary'
      ? '.mobile-book-bar .mobile-book-btn' : cta).first();
    await expect(checkoutCta)
      .toHaveAttribute('href', 'https://ecom.roller.app/timemissioneindhoven/onlinecheckout/nl/products');

    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      checkoutCta.click(),
    ]);
    await popup.waitForURL('https://ecom.roller.app/timemissioneindhoven/onlinecheckout/nl/products');
    await popup.waitForLoadState('domcontentloaded');
    const opened = new URL(popup.url());
    expect(opened.origin + opened.pathname).toBe('https://ecom.roller.app/timemissioneindhoven/onlinecheckout/nl/products');
    expect(opened.searchParams.has('code')).toBe(false);
  });
}
