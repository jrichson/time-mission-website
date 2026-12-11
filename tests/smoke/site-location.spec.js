const { test, expect } = require('@playwright/test');
const {
  REPO_ROOT,
  expectPopupUrl,
  fingerprintAnalyticsLabels,
  gotoHome,
  groupFormUrl,
  i18nCatalog,
  locationById,
  locationsFingerprintFromRecords,
  path,
  prepareSiteSmoke,
  readTaggingConsentProfile,
  waitForLanguageRuntime,
  waiverUrl,
} = require('./site-helpers');

test.beforeEach(async ({ page }) => {
  await prepareSiteSmoke(page);
});

// The picker drills down country > state > venue, so a venue row is on screen only once its
// state (or European country) is open. Opens that area and returns the venue's link.
async function revealVenueInPicker(page, slug) {
  const picker = page.locator('#locationDropdown');
  const link = picker.locator(`a[data-tm-location-slug="${slug}"]`).first();
  if (await link.isVisible()) return link;
  const area = await link.evaluate((el) => el.closest('[data-location-area]')?.dataset.locationArea);
  const back = picker.locator('[data-location-area].is-active [data-location-back]');
  if (await back.isVisible()) await back.click();
  const areaButton = picker.locator(`[data-location-area-target="${area}"]`);
  await areaButton.click();
  await expect(areaButton).toHaveAttribute('aria-expanded', 'true');
  await expect(link).toBeVisible();
  return link;
}

// The picker opens on the state list: open the venue's state (or country) first.
async function revealPickerVenue(page, selector) {
  const link = page.locator(selector).first();
  if (await link.isVisible()) return link;
  const area = await link.evaluate((el) => el.closest('[data-location-area]')?.getAttribute('data-location-area'));
  const back = page.locator('#locationDropdown .location-area-back:visible').first();
  if (await back.count()) await back.click();
  await page.locator(`#locationDropdown [data-location-area-target="${area}"]`).click();
  await expect(link).toBeVisible();
  return link;
}

test('homepage omits the retired Orland Park announcement ticker', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('.ticker-bar')).toHaveCount(0);
  await expect(page.locator('#nav')).toHaveClass(/nav--no-ticker/);
  await expect(page.locator('body')).not.toContainText('ORLAND PARK NOW OPEN');
});

test('desktop location selection keeps the current page context', async ({ page, isMobile }) => {
  // Mobile selection has separate coverage for the compact utility bar.
  test.skip(isMobile, 'desktop-only flow (mobile path covered separately)');

  await page.goto('/groups/corporate?utm_source=test#details');

  await page.locator('#utilityChoose').click();
  await expect(page.locator('#locationDropdown a[data-city="Philadelphia"]')).toHaveAttribute(
    'href',
    '/philadelphia/groups/corporate?utm_source=test#details'
  );
  await expect(page.locator('#locationDropdown a[data-city="Philadelphia"]')).toBeHidden();
  await revealVenueInPicker(page, 'philadelphia');
  await page.locator('#locationDropdown a[data-city="Philadelphia"]').click();

  await expect(page).toHaveURL(/\/philadelphia\/groups\/corporate\?utm_source=test#details$/);
  await expect(page.locator('#utilityLocationName')).toContainText('Philadelphia');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tm_location'))).toBeNull();
});

test('desktop location selector previews Europe venues', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop-only overlay path');

  await page.goto('/?utm_source=paid&utm_campaign=eu');
  await page.locator('#utilityChoose').click();

  const antwerp = page.locator('#locationDropdown a[data-tm-location-slug="antwerp"]').first();
  const brussels = page.locator('#locationDropdown a[data-tm-location-slug="brussels"]').first();
  const houston = page.locator('#locationDropdown a[data-tm-location-slug="houston"]').first();
  const orlandPark = page.locator('#locationDropdown a[data-tm-location-slug="orland-park"]').first();

  await expect(antwerp).toHaveAttribute('data-tm-external-location', 'true');
  await expect(antwerp).toHaveAttribute('data-city', 'Antwerp');
  await expect(antwerp).toHaveAttribute('href', 'https://www.timemission.eu/antwerp?utm_source=paid&utm_campaign=eu');
  await revealVenueInPicker(page, 'antwerp');
  await antwerp.hover();
  await expect(page.locator('#locationInfo .location-info-name')).toContainText('Antwerp');
  await expect(page.locator('#locationInfo .location-info-book')).toContainText('Visit EU Site');
  await expect(page.locator('#locationInfo .location-info-book')).toHaveAttribute('href', 'https://www.timemission.eu/antwerp?utm_source=paid&utm_campaign=eu');

  await expect(brussels).toHaveAttribute('data-tm-external-location', 'true');
  await expect(brussels).toHaveAttribute('data-city', 'Brussels');
  await expect(brussels).toHaveAttribute('href', 'https://www.timemission.eu/brussels?utm_source=paid&utm_campaign=eu');
  await expect(brussels).toContainText('Belgium – Brussels');
  await expect(brussels.locator('.coming-soon-tag')).toHaveCount(0);
  await expect(houston).toContainText('TX – Houston');
  await expect(houston.locator('.coming-soon-tag')).toHaveCount(0);
  await expect(orlandPark).toContainText('IL – Orland Park');
  await expect(orlandPark.locator('.coming-soon-tag')).toHaveCount(0);
  await revealVenueInPicker(page, 'brussels');
  await brussels.hover();
  await expect(page.locator('#locationInfo .location-info-name')).toContainText('Brussels');
  await expect(page.locator('#locationInfo .location-info-book')).toContainText('Visit EU Site');
  await expect(page.locator('#locationInfo .location-info-book')).toHaveAttribute('href', 'https://www.timemission.eu/brussels?utm_source=paid&utm_campaign=eu');
});

test('US location selector distinguishes upcoming venues and newly opened Eindhoven', async ({ page }) => {
  await page.goto('/');

  const badgeSlugs = await page.locator('#locationDropdown a:has(.coming-soon-tag)')
    .evaluateAll((links) => links.map((link) => link.getAttribute('data-tm-location-slug')));

  expect([...badgeSlugs].sort()).toEqual(['boston', 'dallas', 'eindhoven', 'nashville', 'scottsdale']);
  await expect(page.locator('#locationDropdown a[data-tm-location-slug="dallas"] .coming-soon-tag')).toHaveText('NOW OPEN');
  await expect(page.locator('#locationDropdown a[data-tm-location-slug="dallas"]')).toHaveClass(/location-open-now/);
  await expect(page.locator('#locationDropdown a[data-tm-location-slug="eindhoven"] .coming-soon-tag')).toHaveText('NOW OPEN');
  await expect(page.locator('#locationDropdown a[data-tm-location-slug="eindhoven"]')).toHaveClass(/location-open-now/);
});

test('Dallas offers booking without the retired free-ticket signup', async ({ page }) => {
  await page.goto('/dallas');
  await page.evaluate(async () => { await window.TM.ready; });

  const cta = page.locator('.nav .btn-tickets').first();
  await expect(cta).toHaveAttribute('data-tm-roller-checkout', /^https:\/\/book\.dallas\.timemission\.com\/TimeMissiondallas\//);
  await expect(page.locator('a[href*="/dallas/signup"]')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('Ticket Sign-Up');
  await expect(cta).toContainText('Book Now');
});

test('Dallas ?book=1 opens the book.dallas checkout on the page', async ({ page }) => {
  await page.route('https://cdn.rollerdigital.com/scripts/widget/checkout_iframe.js', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: 'window.RollerCheckout = { show: function () { window.__rollerShown = true; } };',
  }));
  await page.goto('/dallas?book=1');
  await page.waitForFunction(() => window.__rollerShown === true);
  await expect(page).toHaveURL(/\/dallas$/);
  await expect(page.locator('script#roller-checkout')).toHaveAttribute(
    'data-checkout',
    'https://book.dallas.timemission.com/TimeMissiondallas/onlinecheckout/en-US/products',
  );
});

test('Nashville books on Roller and no longer links to the free-ticket sign-up', async ({ page }) => {
  await page.goto('/nashville');
  await page.evaluate(async () => { await window.TM.ready; });

  const cta = page.locator('.nav .btn-tickets').first();
  await expect(cta).toHaveAttribute('data-tm-roller-checkout', /book\.nashville\.timemission\.com\/timemissionnashville\//);
  await expect(cta).toContainText('Book Now');
  await expect(page.locator('a[href*="/nashville/signup"]')).toHaveCount(0);
  // Phones hide the hero button (the fixed bar books instead), so look for one that is shown.
  await expect(page.locator('main [data-tm-booking-trigger][data-tm-location="nashville"]:visible').first()).toBeVisible();
});

test('Scottsdale is coming soon and location lists mark upcoming venues', async ({ page }) => {
  await page.goto('/locations');

  const scottsdale = page.locator('.loc-row[href="/scottsdale"]');
  // Grouped under its state heading, so the card shows the city alone.
  await expect(page.locator('#area-us-az .loc-area-title')).toHaveText('Arizona');
  await expect(scottsdale.locator('.loc-name')).toHaveText('Scottsdale');
  await expect(scottsdale.locator('.loc-status')).toHaveText('Coming Soon');
  await expect(scottsdale.locator('.loc-address')).toContainText('15745 Hayden Rd, Scottsdale, AZ 85260');
  await expect(page.locator('.loc-row.is-coming-soon .loc-status').first()).toHaveText('Coming Soon');
  const openStatuses = await page.locator('.loc-row:not(.is-coming-soon) .loc-status').allTextContents();
  expect(openStatuses.every((status) => !/coming soon/i.test(status))).toBe(true);
  const scottsdalePicker = page.locator('#locationDropdown a[data-tm-location-slug="scottsdale"]');
  await expect(scottsdalePicker.locator('.location-link-label')).toHaveText('AZ – Scottsdale');
  await expect(scottsdalePicker.locator('.coming-soon-tag')).toHaveText('Coming Soon');
  await expect(page.locator('.footer-location-list a[href="/scottsdale"]')).toContainText('AZ – Scottsdale*');

  await scottsdale.click();
  await expect(page).toHaveURL(/\/scottsdale$/);
  await expect(page).toHaveTitle('Time Mission Scottsdale, AZ | Coming Soon');
  await expect(page.locator('.hero')).toContainText('Coming Soon');
  await expect(page.locator('.footer-loc-address')).toContainText('15745 Hayden Rd');
  await expect(page.locator('.footer-loc-address')).toContainText('Scottsdale, AZ 85260');
  // Coming-soon venues now send sign-ups to their own page instead of the contact form.
  await expect(page.locator('.hero .btn-location-lead')).toHaveAttribute('href', '/scottsdale/signup');
  await expect(page.locator('.nav-right .btn-tickets')).toHaveAttribute('href', '/scottsdale/signup');

  let signup = null;
  await page.route('**/api/newsletter', async (route) => {
    signup = route.request().postData();
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto('/scottsdale/signup');
  await expect(page).toHaveTitle(/Scottsdale Sign Up/);
  // The sign-up is the site's own form, so it does not depend on Klaviyo loading.
  const signupForm = page.locator('form.tm-cs-signup__form');
  await expect(signupForm).toBeVisible();
  await expect(signupForm).toHaveAttribute('action', '/api/newsletter');
  await expect(signupForm.locator('input[name="location"]')).toHaveValue('scottsdale');
  await expect(signupForm.locator('input[name="email"]')).toHaveAttribute('required', '');
  await expect(page.locator('.tm-cs-signup__back')).toHaveAttribute('href', '/scottsdale');
  await signupForm.locator('input[name="given_name"]').fill('Ana');
  await signupForm.locator('input[name="email"]').fill('ana@example.com');
  await signupForm.locator('input[name="marketing_opt_in"]').check();
  await signupForm.locator('button[type="submit"]').click();
  await expect.poll(() => signup).toContain('ana@example.com');
  expect(signup).toMatch(/name="location"\s+scottsdale/);
  await expect(page).toHaveURL(/\/contact-thank-you$/);

  await page.goto('/es/locations');
  await page.evaluate(async () => { await window.TM.ready; });
  const spanishScottsdale = page.locator('#locationDropdown a[data-tm-location-slug="scottsdale"]');
  await expect(spanishScottsdale.locator('.location-link-label')).toContainText('Scottsdale');
  await expect(spanishScottsdale.locator('.coming-soon-tag')).toHaveText(i18nCatalog.translations.es['location.comingSoon']);
  const eindhoven = page.locator('#locationDropdown a[data-tm-location-slug="eindhoven"]');
  await expect(eindhoven).toContainText('¡YA ABIERTO!');
  await expect(eindhoven).not.toContainText('*');
});

test('Edison has a local location page whose action links lead to Supercharged NJ', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop-only overlay path');

  await page.goto('/?utm_source=paid&utm_campaign=edison');
  await page.locator('#utilityChoose').click();
  // The picker opens on the state list; New Jersey holds Edison.
  await page.locator('#locationDropdown [data-location-area-target="us-nj"]').click();

  const edison = page.locator('#locationDropdown a[data-tm-location-slug="edison"]').first();
  await expect(edison).toContainText('NJ – Edison');
  await expect(edison.locator('.coming-soon-tag')).toHaveCount(0);
  await expect(edison).not.toHaveAttribute('data-tm-external-location', 'true');
  await expect(edison).toHaveAttribute('href', '/edison?utm_source=paid&utm_campaign=edison');

  await revealVenueInPicker(page, 'edison');
  await edison.hover();
  await expect(page.locator('#locationInfo .location-info-name')).toContainText('Edison');
  await expect(page.locator('#locationInfo .location-info-book')).toContainText('Visit Location Site');
  await expect(page.locator('#locationInfo .location-info-book')).toHaveAttribute(
    'href',
    'https://www.superchargednj.com/book-time-mission/?utm_source=paid&utm_campaign=edison',
  );

  await edison.click();
  await expect(page).toHaveURL(/\/edison\?utm_source=paid&utm_campaign=edison$/);
  await expect(page).toHaveTitle('Time Mission Edison, NJ at Supercharged – 25+ Mission Rooms');
  await expect(page.locator('.ticker-bar')).toHaveCount(0);
  await expect(page.locator('.hero .btn-location-book')).toHaveAttribute(
    'href',
    'https://www.superchargednj.com/book-time-mission/?utm_source=paid&utm_campaign=edison',
  );
  await expect(page.locator('.final-cta .btn-location-book')).toHaveAttribute(
    'href',
    'https://www.superchargednj.com/book-time-mission/?utm_source=paid&utm_campaign=edison',
  );
  await expect(page.locator('nav .btn-tickets')).toHaveAttribute(
    'href',
    'https://www.superchargednj.com/book-time-mission/?utm_source=paid&utm_campaign=edison',
  );

  await page.goto('/locations');
  const locationRow = page.locator('.loc-row[href="/edison"]');
  await expect(locationRow.locator('.loc-name')).toHaveText('Edison');
  await expect(locationRow).toContainText('Now Open');
  await expect(locationRow).toContainText('987 US-1, Edison, NJ 08817');
  await expect(locationRow).not.toHaveAttribute('target', '_blank');
});

test('US locations omit tickers after runtime initialization and schedule refresh', async ({ page }) => {
  for (const slug of ['houston', 'philadelphia', 'edison', 'boston', 'mount-prospect', 'orland-park', 'manassas']) {
    await page.goto('/' + slug);
    await page.evaluate(async () => {
      await window.TM.ready;
      window.TMTickerSchedule?.refresh(new Date('2027-01-01T00:00:00Z'));
    });
    await expect(page.locator('.ticker-bar')).toHaveCount(0);
    await expect(page.locator('#nav')).toHaveClass(/nav--no-ticker/);
  }
});

test('Dallas pages show the holiday bonus ticker on the US site', async ({ page }) => {
  for (const path of ['/dallas', '/dallas/creators', '/dallas/educators']) {
    await page.goto(path);
    await page.evaluate(async () => {
      await window.TM.ready;
      window.TMTickerSchedule?.refresh(new Date('2026-11-05T00:00:00Z'));
    });
    // The scrolling ticker repeats the message, and the CMS banner adds the Learn More link
    // (release builds only), so check for the text and, when present, the link target.
    const item = page.locator('.ticker-bar .ticker-item').first();
    await expect(item).toContainText('🎁 Holiday Bonus: $15 per ticket for 2027!');
    const links = item.locator('a');
    if (await links.count()) await expect(links.first()).toHaveAttribute('href', /\/dallas\/bonus-offer$/);
    await expect(page.locator('#nav')).not.toHaveClass(/nav--no-ticker/);
  }
  await page.goto('/es/dallas');
  await expect(page.locator('.ticker-bar .ticker-item').first()).toContainText('🎁 Bono de las fiestas: ¡$15 por entrada para 2027!');
});

test('Nashville pages show the opening offer ticker', async ({ page }) => {
  for (const path of ['/nashville', '/nashville/grand-opening']) {
    await page.goto(path);
    await page.evaluate(async () => {
      await window.TM.ready;
      window.TMTickerSchedule?.refresh(new Date('2026-12-10T00:00:00Z'));
    });
    // The "Learn more" link to the offer page comes from the CMS banner, so local
    // builds show the text alone and release builds add the link.
    const item = page.locator('.ticker-bar .ticker-item').first();
    await expect(item).toContainText('OPENING OFFER: 50% OFF TICKETS');
    const links = item.locator('a');
    if (await links.count()) await expect(links.first()).toHaveAttribute('href', /\/nashville\/grand-opening$/);
    await expect(page.locator('#nav')).not.toHaveClass(/nav--no-ticker/);
  }
  await page.goto('/es/nashville');
  await expect(page.locator('.ticker-bar .ticker-item').first()).toContainText('OFERTA DE APERTURA: 50% DE DESCUENTO EN ENTRADAS');
});

test('desktop location selector hands Brussels off to the EU site', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop-only overlay path');

  await page.goto('/?utm_source=paid&utm_campaign=eu');
  await page.locator('#utilityChoose').click();

  const brussels = page.locator('#locationDropdown a[data-tm-location-slug="brussels"]').first();
  await revealPickerVenue(page, '#locationDropdown a[data-tm-location-slug="brussels"]');

  await page.route('https://www.timemission.eu/**', async (route) => {
    await route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Time Mission EU</title>' });
  });
  await revealVenueInPicker(page, 'brussels');
  await expectPopupUrl(
    page,
    () => brussels.click(),
    'https://www.timemission.eu/brussels?utm_source=paid&utm_campaign=eu',
  );
  await expect(page).toHaveURL(/\/\?utm_source=paid&utm_campaign=eu$/);
  await expect(page.locator('#utilityChoose')).toHaveText('Choose your location');
  await expect.poll(() => page.evaluate(() => window.TM?.current?.slug || null)).toBeNull();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tm_location'))).toBeNull();
});

test('Europe location fallback links preserve tracking params', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop-only overlay path');

  await page.goto('/groups/corporate?utm_source=paid&utm_campaign=spring&book=1');
  await page.locator('#utilityChoose').click();

  await expect(page.locator('#locationDropdown a[data-tm-location-slug="antwerp"]'))
    .toHaveAttribute('href', 'https://www.timemission.eu/antwerp?utm_source=paid&utm_campaign=spring');
  await expect(page.locator('#locationDropdown a[data-tm-location-slug="brussels"]'))
    .toHaveAttribute('href', 'https://www.timemission.eu/brussels?utm_source=paid&utm_campaign=spring');
  await expect(page.locator('#locationDropdown a[data-tm-location-slug="eindhoven"]'))
    .toHaveAttribute(
      'href',
      'https://www.timemission.eu/eindhoven?utm_source=paid&utm_campaign=spring',
    );
});

test('hard refresh on shared pages clears stale saved location', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tm_location', 'philadelphia');
    localStorage.setItem('timeMissionLocation', 'Philadelphia');
  });

  await page.goto('/groups');
  await expect.poll(() => page.evaluate(() => window.TM?.locations?.length || 0)).toBeGreaterThan(0);

  await expect.poll(() => page.evaluate(() => window.TM?.current?.slug || null)).toBeNull();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tm_location'))).toBeNull();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('timeMissionLocation'))).toBeNull();
  await expect(page.locator('#utilityChoose')).toHaveText('Choose your location');
});

test('desktop location hover renders address map preview before selection', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop-only preview path');

  await page.goto('/');
  await page.locator('.language-switcher--desktop .language-menu-btn').click();
  await page.locator('.language-switcher--desktop [data-language-option="es"]').click();
  await expect(page).toHaveURL(/\/es\/?$/);
  await waitForLanguageRuntime(page, true);
  await page.locator('#utilityChoose').click();
  await expect(page.locator('#locationDropdown')).toHaveClass(/open/);
  await expect(page.locator('#locationDropdown .location-dropdown-title')).toHaveText(i18nCatalog.translations.es['location.title']);

  await revealVenueInPicker(page, 'mount-prospect');
  await page.locator('#locationDropdown a[data-city="Mount Prospect"]').hover();
  const className = await page.locator('#locationDropdown').evaluate((el) => el.className || '');
  expect(className).toContain('open');
  expect(className).not.toContain('navigating');
  await expect(page).toHaveURL(/\/es$/);
  await expect(page.locator('#locationInfo .location-info-name')).toContainText('Mount Prospect');
  await expect(page.locator('#locationInfo .location-info-address')).toContainText('132 Randhurst Village Drive');
  await expect(page.locator('#locationInfo .location-info-directions')).toContainText(i18nCatalog.translations.es['location.getDirections']);
  await expect(page.locator('#locationInfo .location-hours-days').first()).toContainText(i18nCatalog.translations.es['location.day.mon']);
  await expect(page.locator('#locationInfo .location-info-book')).toContainText(i18nCatalog.translations.es['nav.bookNow']);
  await expect(page.locator('#locationInfo .location-info-contact')).toHaveCount(0);
  await expect(page.locator('#locationMap iframe')).toHaveAttribute('src', /google\.com\/maps/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tm_location'))).toBeNull();
});

test('location page drives nav state and ticket panel default location', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  await page.goto('/mount-prospect');
  await expect(page.locator('#utilityLocationName')).toContainText('Mount Prospect');
  await expect.poll(() => page.evaluate(() => window.TM?.current?.slug || null)).toBe('mount-prospect');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tm_location'))).toBeNull();
  await expect(page.locator('.nav-right .btn-tickets')).toHaveAttribute(
    'href',
    '#'
  );
  await expect(page.locator('.nav-right .btn-tickets')).toHaveAttribute(
    'data-tm-booking-url',
    'https://book.mountprospect.timemission.com/timemissionmountprospect/onlinecheckout/en-us/home'
  );
  await expect(page.locator('.nav-right .btn-tickets')).toHaveAttribute('data-tm-location', 'mount-prospect');

  await page.evaluate(() => window.TMBooking.open({ kind: 'tickets' }));
  await expect(page.locator('#ticketPanel')).toHaveClass(/active/);
  await expect(page.locator('#ticketLocation')).toHaveValue('mount-prospect');
  await expect(page.locator('#ticketBookBtn')).toHaveAttribute(
    'href',
    '#'
  );
  await expect(page.locator('#ticketBookBtn')).toHaveAttribute(
    'data-tm-booking-url',
    'https://book.mountprospect.timemission.com/timemissionmountprospect/onlinecheckout/en-us/home'
  );
});

test('Lincoln publishes its 2-4 player limit across the location experience', async ({ page }) => {
  await page.goto('/lincoln');

  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /groups of 2–4/);
  // The hero subtext is one row now; it still has to state Lincoln's own team size.
  await expect(page.locator('.hero .hero-subtext-row')).toContainText('Teams of 2-4');
  await expect(page.locator('.hero .hero-subtext-row')).not.toContainText('2-5');
  await expect(page.locator('.stat-card').filter({ hasText: 'Players Per Team' }).locator('.stat-number'))
    .toHaveText('2-4');
  await expect(page.locator('#ticketPlayersInfo')).toHaveText('Teams of 2-4 players per mission');

  await page.locator('#ticketLocation').selectOption('manassas', { force: true });
  await expect(page.locator('#ticketPlayersInfo')).toHaveText('Teams of 2-5 players per mission');
  await page.locator('#ticketLocation').selectOption('lincoln', { force: true });
  await expect(page.locator('#ticketPlayersInfo')).toHaveText('Teams of 2-4 players per mission');

  await page.evaluate(() => window.TMI18n.setLanguage('es'));
  await expect(page.locator('#ticketPlayersInfo')).toHaveText('Equipos de 2 a 4 jugadores por misión');
});

test('Philadelphia is now open across its banner, selector, and booking experience', async ({ page }) => {
  await page.goto('/philadelphia');

  const checkoutUrl = 'https://book.philadelphia.timemission.com/timemissionphiladelphiapa/onlinecheckout/en-us/home';
  const philadelphiaMenuLink = page.locator('#locationDropdown a[data-tm-location-slug="philadelphia"]').first();

  await expect(page).toHaveTitle('Time Mission Philadelphia, PA in Center City – 25+ Mission Rooms');
  await expect(page.locator('.tm-closure-strip')).toHaveCount(0);
  await expect(page.locator('#temporaryClosureModal')).toHaveCount(0);
  await expect(page.locator('.ticker-bar')).toHaveCount(0);
  await expect(philadelphiaMenuLink.locator('.coming-soon-tag')).toHaveCount(0);
  await expect(page.locator('.hero-cta .btn-tickets')).toHaveAttribute('href', '#');
  await expect(page.locator('.hero-cta .btn-tickets')).toHaveAttribute('data-tm-booking-trigger', '');
  await expect(page.locator('.hero-cta .btn-tickets')).toHaveAttribute('data-tm-booking-url', checkoutUrl);
  await expect(page.locator('.nav-right .btn-tickets')).toHaveAttribute('href', '#');
  await expect(page.locator('.nav-right .btn-tickets')).toHaveAttribute('data-tm-booking-trigger', '');
});

test('Boston coming-soon page publishes the address and lead-only CTAs', async ({ page }) => {
  await page.goto('/boston');

  const bostonMenuLink = page.locator('#locationDropdown a[data-tm-location-slug="boston"]').first();
  const footer = page.locator('footer.footer');

  await expect(page).toHaveTitle('Time Mission Boston, MA | Coming Soon');
  await expect(page.locator('.ticker-bar')).toHaveCount(0);
  await expect(bostonMenuLink.locator('.coming-soon-tag')).toHaveText('Coming Soon');
  // Coming-soon venues now send sign-ups to their own page instead of the contact form.
  await expect(page.locator('.nav-right .btn-tickets')).toHaveAttribute('href', '/boston/signup');
  await expect(page.locator('.nav-right .btn-tickets')).toHaveText('Sign Up');
  await expect(page.locator('.nav-right .btn-tickets')).not.toHaveAttribute('data-tm-booking-trigger', '');
  await expect(page.locator('.mobile-book-bar .btn-tickets')).toHaveAttribute('href', '/boston/signup');
  await expect(page.locator('.mobile-book-bar .btn-tickets')).not.toHaveAttribute('data-tm-booking-trigger', '');
  await expect(page.locator('.hero .btn-location-lead')).toHaveAttribute('href', '/boston/signup');
  await expect(footer.locator('.footer-locations-title')).toHaveText('Boston');
  await expect(footer.locator('.footer-loc-address')).toContainText('200 State St');
  await expect(footer.locator('.footer-loc-address')).toContainText('Boston, MA 02109');

  await page.goto('/locations');
  const bostonLocationRow = page.locator('.loc-row[href="/boston"]');
  await expect(bostonLocationRow).toContainText('Boston');
  await expect(bostonLocationRow).toContainText('Coming Soon');
  await expect(bostonLocationRow).toContainText('200 State St, Boston, MA 02109');

  // Pages under /boston keep the sign-up link at /boston/signup, and the page tags sign-ups as Boston.
  await page.goto('/boston/faq');
  await expect(page.locator('.nav-right .btn-tickets')).toHaveAttribute('href', '/boston/signup');
  await page.goto('/boston/signup');
  await expect(page.locator('.nav-right .btn-tickets')).toHaveAttribute('href', '/boston/signup');
  const signupForm = page.locator('form.tm-cs-signup__form');
  await expect(signupForm).toBeVisible();
  await expect(signupForm).toHaveAttribute('action', '/api/newsletter');
  await expect(signupForm.locator('input[name="location"]')).toHaveValue('boston');
  await expect(page.locator('.tm-cs-signup__back')).toHaveAttribute('href', '/boston');
});

test('location pages render footer contact details with accordion hours', async ({ page }) => {
  await page.goto('/mount-prospect');

  const footer = page.locator('footer.footer');
  await expect(page.locator('footer.footer')).toHaveCount(1);
  await expect(footer.locator('.footer-locations-title')).toHaveText('Mount Prospect');
  await expect(footer.locator('.footer-locations-dropdown')).toBeHidden();
  await expect(footer.locator('.footer-location-info')).toBeVisible();
  await expect(footer.locator('.footer-loc-address')).toContainText('132 Randhurst Village Drive');
  await expect(footer.locator('.footer-loc-address')).toContainText('Mount Prospect, IL 60056');
  await expect(footer.locator('.footer-loc-phone')).toHaveText('(847) 250-9560');
  await expect(footer.locator('.footer-loc-phone')).toHaveAttribute('href', 'tel:+18472509560');
  await expect(footer.getByRole('button', { name: 'Change Location' })).toBeVisible();

  const hours = footer.locator('.footer-loc-hours-details');
  await expect(hours.locator('.footer-loc-hours-summary')).toContainText('Hours');
  await expect(hours).not.toHaveAttribute('open', '');
  await hours.locator('.footer-loc-hours-summary').click();
  await expect(hours).toHaveAttribute('open', '');
  await expectWeeklyThenSpecialRows(hours);
});

// Weekly rows come first, grouped when days share hours ("Mon – Thu"), starting Mon and
// ending Sun. Upcoming special-date rows (if any) follow under a "Special hours" label.
async function expectWeeklyThenSpecialRows(hours) {
  const rows = hours.locator('.footer-hours-row');
  const special = hours.locator('.footer-hours-row--special');
  const count = await rows.count();
  const specialCount = await special.count();
  const weeklyCount = count - specialCount;
  expect(weeklyCount).toBeGreaterThanOrEqual(1);
  expect(weeklyCount).toBeLessThanOrEqual(7);
  await expect(rows.first()).toContainText(/^Mon/);
  await expect(rows.nth(weeklyCount - 1)).toContainText(/Sun/);
  for (let index = 0; index < weeklyCount; index += 1) {
    await expect(rows.nth(index)).not.toHaveClass(/footer-hours-row--special/);
  }
  for (let index = weeklyCount; index < count; index += 1) {
    await expect(rows.nth(index)).toHaveClass(/footer-hours-row--special/);
  }
  await expect(hours.locator('.footer-hours-heading')).toHaveCount(specialCount ? 1 : 0);
  return { rows, special, weeklyCount, specialCount };
}

// Holiday dates come from the CMS, and for some venues from Yext, so their
// number changes. Check that the weekly rows come first, the dated rows
// follow, and Labor Day leads the dated rows at this fixed clock.
async function expectFooterHoursRows(hours) {
  const { rows, special, weeklyCount, specialCount } = await expectWeeklyThenSpecialRows(hours);
  expect(specialCount).toBeGreaterThanOrEqual(1);
  await expect(special.first()).toContainText('Labor Day');
  await expect(special.first()).toContainText('10am – 10pm');
  await expect(rows.nth(weeklyCount)).toContainText('Labor Day');
}

test('Houston location page renders launch footer contact hours from location data', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-08-21T12:00:00.000Z'));
  await page.goto('/houston');

  const footer = page.locator('footer.footer');
  await expect(footer.locator('.footer-locations-title')).toHaveText('Houston');
  await expect(footer.locator('.footer-location-info')).toBeVisible();
  await expect(footer.locator('.footer-loc-address')).toContainText('7620 Katy Fwy');
  await expect(footer.locator('.footer-loc-phone')).toHaveText('(713) 588-1630');

  const hours = footer.locator('.footer-loc-hours-details');
  await expect(hours).not.toHaveAttribute('open', '');
  await hours.locator('.footer-loc-hours-summary').click();
  await expect(hours).toHaveAttribute('open', '');
  await expectFooterHoursRows(hours);
});

test('selected location updates shared footer contact panel', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-08-21T12:00:00.000Z'));
  await page.goto('/');

  const footer = page.locator('footer.footer');
  await expect.poll(() => page.evaluate(() => window.TM?.locations?.length || 0)).toBeGreaterThan(0);
  await page.evaluate(() => window.TM.clear());
  await expect(footer.locator('.footer-location-info')).toBeHidden();
  await expect(footer.locator('.footer-locations-dropdown')).toBeVisible();

  await page.evaluate(() => window.TM.select('houston'));
  await expect(footer.locator('.footer-locations-title')).toHaveText('Houston');
  await expect(footer.locator('.footer-locations-dropdown')).toBeHidden();
  await expect(footer.locator('.footer-location-info')).toBeVisible();
  await expect(footer.locator('.footer-loc-address')).toContainText('7620 Katy Fwy');
  await expect(footer.locator('.footer-loc-phone')).toHaveText('(713) 588-1630');

  const hours = footer.locator('.footer-loc-hours-details');
  await expect(hours).not.toHaveAttribute('open', '');
  await hours.locator('.footer-loc-hours-summary').click();
  await expectFooterHoursRows(hours);

  await page.evaluate(() => window.TM.select('mount-prospect'));
  await expect(footer.locator('.footer-locations-title')).toHaveText('Mount Prospect');
  await expect(hours).not.toHaveAttribute('open', '');

  await page.evaluate(() => window.TM.clear());
  await expect(footer.locator('.footer-location-info')).toBeHidden();
  await expect(footer.locator('.footer-locations-dropdown')).toBeVisible();
  await expect(footer.locator('.footer-locations-title')).toHaveText('Locations');
});

test('location pages link to their own subpages from the Groups card', async ({ page }) => {
  const routes = require(path.join(REPO_ROOT, 'src/data/routes.json')).routes;
  const hasHoustonHolidayPage = routes.some((route) => route.canonicalPath === '/houston/holiday-party' && route.sitemap === true);

  await page.goto('/west-nyack');
  const westNyackLinks = page.locator('#groups .location-local-links');
  await expect(westNyackLinks.locator('.location-local-links-label')).toHaveText('At Time Mission West Nyack');
  await expect(westNyackLinks.getByRole('link', { name: 'Creator Program' })).toHaveAttribute('href', '/west-nyack/creators');

  await page.goto('/houston');
  const houstonLinks = page.locator('#groups .location-local-links');
  await expect(houstonLinks.getByRole('link', { name: 'Educators' })).toHaveAttribute('href', '/houston/educators');
  await expect(page.locator('#groups .groups-event-type').filter({ hasText: 'Holidays' }))
    .toHaveAttribute('href', hasHoustonHolidayPage ? '/houston/holiday-party' : '/groups/holidays');

  // Every open US location links to its SEO landing pages.
  await page.goto('/edison');
  const edisonLinks = page.locator('#groups .location-local-links');
  await expect(edisonLinks.getByRole('link', { name: 'Things to Do' })).toHaveAttribute('href', '/edison/things-to-do');
  await expect(edisonLinks.getByRole('link', { name: 'Kids & Family' })).toHaveAttribute('href', '/edison/kids-and-family');
  await expect(edisonLinks.getByRole('link', { name: 'Birthday Parties' })).toHaveAttribute('href', '/edison/birthday-parties');
});
