const { test, expect } = require('@playwright/test');
const { prepareSiteSmoke, waitForLanguageRuntime } = require('./site-helpers');

const BRUSSELS_SCHOOL_CHECKOUT = 'https://ecom.roller.app/TERMINAL1/timemission/nl-BE/products?code=SCHOOL20';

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
  // The long Dutch word carries a soft hyphen so it breaks as VERJAARDAGS- / FEESTJES.
  const heading = 'VERJAARDAGS\u00adFEESTJES';
  const response = await request.get('/nl/groups/birthdays');
  expect(await response.text()).toContain(`<span class="highlight">${heading}</span>`);
  await page.goto('/nl/groups/birthdays');
  await waitForLanguageRuntime(page, true);
  const emphasis = page.locator('h1 .highlight');
  await expect(emphasis).toHaveText(heading);
  await page.evaluate(() => window.TMI18n.setLanguage('nl'));
  await expect(emphasis).toHaveText(heading);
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

// 'round-two Dutch newsletters and reviewed venue content render correctly' is a static check now:
// scripts/static-smoke/eu-profile-pages.mjs.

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

// 'EU artifact exposes its identity and isolated location data' is a static check now:
// scripts/static-smoke/eu-package.mjs.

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

// 'Dutch venue route is server localized with reciprocal SEO metadata' is a static check now:
// scripts/static-smoke/eu-profile-pages.mjs.
// 'localized EU routes translate page-owned body copy and metadata' is a static check now:
// scripts/static-smoke/eu-profile-pages.mjs.
// 'localized EU mission names and image labels remain in English' is a static check now:
// scripts/static-smoke/eu-profile-pages.mjs.
// 'every localized EU route renders in each enabled language' is a static check now:
// scripts/static-smoke/eu-localized-routes.mjs.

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

test('selected EU language persists across location and FAQ navigation', { tag: '@both' }, async ({ page, isMobile }) => {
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

// The translated announcement and footer text is a static check now: 'localized EU routes
// translate their announcement and footer chrome' in scripts/static-smoke/eu-profile-pages.mjs.
test('localized EU route footers fit the viewport', { tag: '@both' }, async ({ page }) => {
  for (const route of ['/nl/antwerp', '/fr/brussels', '/es/eindhoven']) {
    await page.goto(route);
    const layout = await page.locator('.footer').evaluate((footer) => ({
      clientWidth: footer.clientWidth,
      scrollWidth: footer.scrollWidth,
      viewportWidth: window.innerWidth,
    }));
    expect(layout.clientWidth, route).toBeLessThanOrEqual(layout.viewportWidth);
    expect(layout.scrollWidth, route).toBeLessThanOrEqual(layout.clientWidth + 1);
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

test('browser language produces a suggestion instead of a forced redirect', { tag: '@both' }, async ({ page }) => {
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

// The region order, venue tags and links are a static check now: 'EU navigation lists Europe
// before the United States' in scripts/static-smoke/eu-profile-pages.mjs. The contact email
// and the ticket picker are written by JavaScript, so they stay here.
test('EU contact email and ticket picker follow the European venues', async ({ page }) => {
  await page.goto('/contact');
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

test('the cookie bar fits the screen in Dutch and gives way to the booking bar after a choice', { tag: '@both' }, async ({ page, isMobile }) => {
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

// 'US venue HTML and form artifacts are absent from the EU package' and 'EU sends the US-only
// Creator Program page to timemission.com' are static checks now: scripts/static-smoke/eu-package.mjs.

// The English, Dutch and French listings are static checks now: scripts/static-smoke/eu-profile-pages.mjs.
// Spanish stays here because navigation-context.js adds /es to the timemission.com link at runtime.
for (const prefix of ['/es']) {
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


// Bancontact Pay can't finish inside the Roller overlay, so Brussels Book Now opens the checkout page itself.
for (const [path, language] of [['/brussels', 'en'], ['/fr/brussels', 'fr']]) {
  test(`Brussels ${path} Book Now opens the Roller checkout page`, { tag: '@both' }, async ({ page, context, isMobile }) => {
    const checkout = `https://ecom.roller.app/terminal1/timemission/${language}/products`;
    await context.route('https://ecom.roller.app/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>Roller</title>' }));
    await page.goto(path);
    await page.evaluate(async () => { await window.TM.ready; });
    await expect(page.locator('.hero-cta a.btn-primary')).toHaveAttribute('href', checkout);
    const languageSuggestion = page.locator('[data-language-suggestion]');
    if (await languageSuggestion.isVisible()) {
      await languageSuggestion.locator('[data-language-suggestion-dismiss]').click();
    }
    // Phones use the fixed booking bar in place of the hero action.
    const checkoutCta = page.locator(isMobile ? '.mobile-book-bar .mobile-book-btn' : '.nav-right .btn-tickets').first();

    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      checkoutCta.click(),
    ]);
    await popup.waitForLoadState('domcontentloaded');
    const opened = new URL(popup.url());
    expect(opened.origin + opened.pathname).toBe(checkout);
    await expect(page.locator('#roller-checkout[data-checkout]')).toHaveCount(0);
  });
}

for (const cta of ['.nav-right .btn-tickets', '.hero-cta a.btn-primary']) {
  // iDEAL payments fail inside the Roller overlay, so Book Now opens the checkout page itself.
  test(`Eindhoven ${cta} opens the Roller checkout page`, { tag: '@both' }, async ({ page, context, isMobile }) => {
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

  test(`Dutch Eindhoven ${cta} opens the Dutch Roller checkout`, { tag: '@both' }, async ({ page, context, isMobile }) => {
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
