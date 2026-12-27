// @ts-check
const { test, expect } = require('@playwright/test');
const { prepareSmokePage } = require('./network');

// The smoke stub never issues a Turnstile token, so each test sets one when the check "finishes".
const setToken = (page, value) => page.evaluate((token) => {
  const form = document.querySelector('form.contact-form');
  let input = form.querySelector('[name="cf-turnstile-response"]');
  if (!input) {
    input = Object.assign(document.createElement('input'), { type: 'hidden', name: 'cf-turnstile-response' });
    form.append(input);
  }
  input.value = token;
}, value);

async function openFilledForm(page) {
  await prepareSmokePage(page);
  await page.goto('/contact');
  const form = page.locator('form.contact-form');
  await form.locator('[name="name"]').fill('Test Guest');
  await form.locator('[name="email"]').fill('guest@example.com');
  await form.locator('[name="phone"]').fill('+31 6 12345678');
  await form.locator('[name="location"]').selectOption('general');
  await form.locator('[name="subject"]').selectOption('booking');
  await form.locator('[name="message"]').fill('Is this working?');
  return { button: form.locator('button[type="submit"]'), form, status: form.locator('[data-contact-status]') };
}

test('contact form waits for the spam check, sends once and opens the thank-you page', async ({ page }) => {
  const posts = [];
  await page.route('**/api/contact', async (route) => {
    posts.push(route.request());
    await route.fulfill({ json: { ok: true } });
  });
  const { button, status } = await openFilledForm(page);

  await button.click();
  await expect(status).toHaveText('One moment, finishing the spam check…');
  await button.click();
  expect(posts).toHaveLength(0);

  await setToken(page, 'token-1');
  await expect(page).toHaveURL(/\/contact-thank-you$/);
  expect(posts).toHaveLength(1);
  expect(posts[0].headers()['content-type']).toContain('application/x-www-form-urlencoded');
  expect(posts[0].postData()).toContain('cf-turnstile-response=token-1');
});

test('contact form keeps the message and shows the problem when sending fails', async ({ page }) => {
  const replies = [
    { json: { code: 'delivery_failed', error: 'Email delivery failed.', ok: false }, status: 502 },
    { json: { ok: true } },
  ];
  await page.route('**/api/contact', (route) => route.fulfill(replies.shift()));
  const { button, form, status } = await openFilledForm(page);
  await setToken(page, 'token-1');

  await button.click();
  await expect(status).toContainText("couldn't send your message");
  await expect(page).toHaveURL(/\/contact$/);
  await expect(form.locator('[name="message"]')).toHaveValue('Is this working?');

  await button.click();
  await expect(page).toHaveURL(/\/contact-thank-you$/);
});
