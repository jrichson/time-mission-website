const { test, expect } = require('@playwright/test');
const { expectPopupUrl, locationById, prepareSiteSmoke } = require('./site-helpers');

// Stands in for GTM's GA / Google Ads linker: on mousedown it adds _gl to links whose host is
// one of the linker domains, as the live container does (checked against www.timemission.com).
const FAKE_GL = '1*fake*_ga*MTIz';
async function installFakeLinker(page) {
  await page.addInitScript((gl) => {
    document.addEventListener('mousedown', (event) => {
      const link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
      if (!link) return;
      const url = new URL(link.href);
      if (url.hostname === location.hostname) return;
      if (!/(^|\.)roller\.app$|(^|\.)timemission\.(com|eu)$/.test(url.hostname)) return;
      url.searchParams.set('_gl', gl);
      link.href = url.toString();
    }, true);
  }, FAKE_GL);
}

function withGl(url) {
  const decorated = new URL(url);
  decorated.searchParams.set('_gl', FAKE_GL);
  return decorated.toString();
}

async function stubRollerWidget(page) {
  const loads = { count: 0 };
  await page.route('https://cdn.rollerdigital.com/scripts/widget/checkout_iframe.js', async (route) => {
    // Count the times the widget script is run. The idle prefetch that warms the browser cache
    // asks for the same file without running it.
    if (route.request().resourceType() === 'script') loads.count += 1;
    await route.fulfill({
      contentType: 'application/javascript',
      body: 'window.RollerCheckout = { show: function () { window.__rollerShown = (window.__rollerShown || 0) + 1; } };',
    });
  });
  return loads;
}

test.beforeEach(async ({ page }) => {
  await prepareSiteSmoke(page);
});

test('Dallas header Book Now opens the Roller overlay with the linker _gl', async ({ page }) => {
  await installFakeLinker(page);
  await stubRollerWidget(page);
  await page.goto('/dallas');
  await page.evaluate(async () => { await window.TM.ready; });

  const cta = page.locator('.nav .btn-tickets').first();
  const checkoutUrl = await cta.getAttribute('data-tm-roller-checkout');
  await cta.click();

  await expect.poll(() => page.evaluate(() => window.__rollerShown || 0)).toBe(1);
  await expect(page.locator('script#roller-checkout')).toHaveAttribute('data-checkout', withGl(checkoutUrl));
});

test('ticket panel Roller overlay gets the linker _gl and reopens without reloading the widget', async ({ page }) => {
  await installFakeLinker(page);
  const loads = await stubRollerWidget(page);
  await page.goto('/');
  await page.evaluate(async () => { await window.TM.ready; });

  const checkout = 'https://book.manassas.timemission.com/timemissionmanassasmall/onlinecheckout/en-us/home';
  for (const attempt of [1, 2]) {
    await page.evaluate(() => window.TMBooking.open({ kind: 'tickets' }));
    await expect(page.locator('#ticketPanel')).toHaveClass(/active/);
    await page.locator('#ticketLocation').selectOption('manassas');
    await page.locator('#ticketBookBtn').click();
    await expect.poll(() => page.evaluate(() => window.__rollerShown || 0)).toBe(attempt);
  }

  await expect(page.locator('script#roller-checkout')).toHaveAttribute('data-checkout', withGl(checkout));
  expect(loads.count).toBe(1);
});

test('full-page checkout opened from script carries the linker _gl', async ({ page, isMobile }) => {
  await installFakeLinker(page);
  await page.goto('/?utm_source=paid&utm_campaign=eu');
  // Phones hide the hero button and book from the fixed bar at the bottom of the screen.
  await page.locator(isMobile ? '.mobile-book-bar .btn-tickets' : '.hero-cta .btn-tickets').click();

  await expectPopupUrl(
    page,
    () => page.locator('#ticketLocation').selectOption('antwerp'),
    `https://www.timemission.eu/antwerp?utm_source=paid&utm_campaign=eu&_gl=${encodeURIComponent(FAKE_GL)}`,
  );
});

test('gift card button opened with the keyboard still carries the linker _gl', async ({ page }) => {
  await installFakeLinker(page);
  await page.goto('/gift-cards');
  await expect.poll(() => page.evaluate(() => window.TM?.locations?.length || 0)).toBeGreaterThan(0);
  await page.evaluate(() => window.TM.select('philadelphia'));
  const button = page.locator('#giftCardBuyBtn');
  await expect(button).not.toHaveAttribute('aria-disabled', 'true');

  // A keyboard press has no mousedown, so the linker never sees it; the site must decorate.
  await expectPopupUrl(
    page,
    async () => { await button.focus(); await page.keyboard.press('Enter'); },
    withGl(locationById.get('philadelphia').giftCardUrl),
  );
});

test('without a linker the checkout URL is left exactly as configured', async ({ page }) => {
  await stubRollerWidget(page);
  await page.goto('/dallas');
  await page.evaluate(async () => { await window.TM.ready; });

  const cta = page.locator('.nav .btn-tickets').first();
  const checkoutUrl = await cta.getAttribute('data-tm-roller-checkout');
  await cta.click();

  await expect.poll(() => page.evaluate(() => window.__rollerShown || 0)).toBe(1);
  await expect(page.locator('script#roller-checkout')).toHaveAttribute('data-checkout', checkoutUrl);
  await expect(page.locator('[data-tm-linker-probe]')).toHaveCount(0);
});
