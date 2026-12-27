// @ts-check
const { test, expect } = require('@playwright/test');
const { prepareSmokePage } = require('./network');

test('newsletter signup shows a failure, then confirms on the page', async ({ page }) => {
  await prepareSmokePage(page);
  const posts = [];
  const replies = [
    { json: { code: 'delivery_failed', error: 'x', ok: false }, status: 502 },
    { json: { ok: true } },
  ];
  await page.route('**/api/newsletter', async (route) => {
    posts.push(route.request());
    await route.fulfill(replies.shift());
  });
  await page.goto('/privacy');
  const form = page.locator('form.footer-signup-form');
  await form.locator('[name="email"]').fill('guest@example.com');
  await form.locator('[name="marketing_opt_in"]').check();
  await form.locator('button[type="submit"]').click();

  const status = form.locator('[data-newsletter-status]');
  await expect(status).toHaveText('Signing you up…');
  expect(posts).toHaveLength(0);
  // The smoke stub never issues a token; add one as the finished spam check would.
  await form.evaluate((element) => {
    element.append(Object.assign(document.createElement('input'), { type: 'hidden', name: 'cf-turnstile-response', value: 'token-1' }));
  });
  await expect(status).toContainText("couldn't sign you up");
  await expect(form.locator('[name="email"]')).toHaveValue('guest@example.com');

  await form.locator('button[type="submit"]').click();
  await expect(status).toHaveText("You're signed up. Thank you!");
  await expect(page).toHaveURL(/\/privacy$/);
  expect(posts[1].headers()['content-type']).toContain('application/x-www-form-urlencoded');
  expect(posts[1].postData()).toContain('email=guest%40example.com');
});
