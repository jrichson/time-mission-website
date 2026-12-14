const { test, expect } = require('@playwright/test');
const { AxeBuilder } = require('@axe-core/playwright');
const { prepareSmokePage } = require('./network');

test.use({ reducedMotion: 'reduce' });

test.beforeEach(async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 740 });
  await prepareSmokePage(page);
});

const isEu = process.env.TM_SITE_PROFILE === 'eu';
const routes = isEu
  ? ['/', '/nl/contact', '/fr/gift-cards', '/fr/brussels/late-night-special']
  : ['/', '/contact', '/es/contact', '/gift-cards', '/houston/holiday-party'];

for (const route of routes) {
  test(`release accessibility on ${route}`, { tag: '@both' }, async ({ page }) => {
    expect((await page.goto(route)).ok()).toBe(true);
    await expect(page.getByRole('main')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);
  });
}

test('skip link moves focus to the main content', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('location picker contains and restores keyboard focus', async ({ page }) => {
  await page.goto('/');
  // The utility bar opens the picker on every screen size; the old nav button is hidden.
  const trigger = page.locator('#utilityChoose');
  await trigger.press('Enter');
  const picker = page.locator('#locationDropdown');
  await expect(picker).toHaveClass(/open/);
  await expect(page.locator('.location-dropdown-close')).toBeFocused();
  await expect(page.locator('main')).toHaveAttribute('inert', '');
  await page.keyboard.press('Shift+Tab');
  await expect.poll(() => picker.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  await expect(page.locator('.location-dropdown-close')).not.toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('.location-dropdown-close')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(picker).not.toHaveClass(/open/);
  await expect(trigger).toBeFocused();
  await expect(page.locator('main')).not.toHaveAttribute('inert', '');
});

test('mobile menu location bar opens the picker and returns focus to the menu button', { tag: '@mobile-only' }, async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile navigation');
  await page.goto('/');
  const menu = page.locator('.nav-menu-btn');
  await menu.press('Enter');
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.locator('#mobileMenuLocation').press('Enter');
  await expect(page.locator('#locationDropdown')).toHaveClass(/open/);
  await expect(page.locator('.location-dropdown-close')).toBeFocused();
  await expect(page.locator('main')).toHaveAttribute('inert', '');
  // The redesigned menu closes as the picker opens, so focus returns to the menu button.
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Escape');
  await expect(page.locator('#locationDropdown')).not.toHaveClass(/open/);
  await expect(menu).toBeFocused();
  await expect(page.locator('main')).not.toHaveAttribute('inert', '');
});

test('booking restores focus and fits at 200 percent text size', { tag: '@both' }, async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  // Phones hide the hero button and book from the fixed bar at the bottom of the screen.
  const trigger = page.locator(isMobile
    ? '.mobile-book-bar [data-tm-booking-trigger]'
    : '.hero-cta [data-tm-booking-trigger]').first();
  await expect(trigger).toBeVisible();
  await trigger.press('Enter');
  const close = page.locator('#ticketClose');
  const panel = page.locator('#ticketPanel');
  await expect(close).toBeFocused();
  await expect(page.locator('main')).toHaveAttribute('inert', '');
  await page.locator('html').evaluate((html) => { html.style.fontSize = '200%'; });
  await expect.poll(() => panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Tab');
  await expect(page.locator('#ticketLocation')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('embedded checkout fallback keeps focus in the active dialog', async ({ page, isMobile }) => {
  test.skip(isEu, 'Uses a US venue with the Roller fallback');
  await page.route('https://cdn.rollerdigital.com/scripts/widget/checkout_iframe.js', (route) => route.abort());
  await page.route('https://book.manassas.timemission.com/**', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<title>Checkout</title><button>Checkout</button>',
  }));
  await page.goto('/');
  // Phones hide the hero buttons; the sticky Book Now bar is the booking trigger there.
  const trigger = page.locator(isMobile ? '.mobile-book-btn' : '.hero-cta [data-tm-booking-trigger]').first();
  await trigger.press('Enter');
  await page.locator('#ticketLocation').selectOption('manassas');
  const continueBooking = page.locator('#ticketBookBtn');
  await continueBooking.press('Enter');

  const close = page.getByRole('button', { name: 'Close booking', exact: true });
  await expect(close).toBeFocused();
  await expect(page.locator('main')).toHaveAttribute('inert', '');
  await expect(page.locator('#ticketPanel')).toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(close).toBeHidden();
  await expect(continueBooking).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('mission filters announce results and descriptions open by keyboard', async ({ page }) => {
  await page.goto('/missions');
  const mental = page.locator('[data-filter="mental"]');
  await mental.press('Enter');
  await expect(mental).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#mission-filter-status')).toHaveText(/\d+ missions shown/);
  const details = page.getByRole('button', { name: /read more: glitch matrix/i });
  await details.press('Space');
  await expect(page.getByRole('button', { name: /read less: glitch matrix/i })).toHaveAttribute('aria-expanded', 'true');
});

test('hero motion keeps looping and the icon pauses and resumes it', async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const video = page.locator('#heroVideo');
  await expect(video).toHaveAttribute('loop', '');
  // Nothing stops on its own any more.
  await page.clock.fastForward(10000);
  await expect(page.locator('html')).not.toHaveClass(/motion-paused/);

  const pause = page.getByRole('button', { name: 'Pause animations' });
  await expect(pause).toBeVisible();
  await pause.press('Enter');
  await expect(page.locator('html')).toHaveClass(/motion-paused/);
  expect(await video.evaluate((element) => element.paused)).toBe(true);

  await page.getByRole('button', { name: 'Play animations' }).press('Enter');
  await expect(page.locator('html')).not.toHaveClass(/motion-paused/);
  await expect(page.getByRole('button', { name: 'Pause animations' })).toBeVisible();
});

test('Spanish pages label the motion icon in Spanish', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/es');
  await expect(page.getByRole('button', { name: 'Pausar animaciones' })).toBeVisible();
});

test('hero respects reduced motion and forced colors', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/motion-paused/);
  await expect(page.locator('.motion-toggle')).toBeHidden();
  expect(await page.locator('#heroVideo').evaluate((video) => video.paused)).toBe(true);
  expect(await page.locator('.hero-h1-seo').evaluate((heading) => heading.getBoundingClientRect().height)).toBeGreaterThan(1);
});
