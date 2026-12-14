// Moved from tests/smoke/contact.spec.js and tests/smoke/klaviyo-backup.spec.js: the form
// markup these read is written by the build. Whether the Klaviyo backup appears when Klaviyo
// is blocked is runtime behaviour; the browser tests that submit the backup still cover it.
import assert from 'node:assert/strict';
import { attr, page, text } from './dom.mjs';

function one(built, selector) {
  const found = built.$$(selector);
  assert.equal(found.length, 1, `${built.route}: exactly one ${selector}`);
  return found[0];
}

/** The input a label names, like Playwright's getByLabel (case-insensitive substring). */
function inputByLabel(built, scope, label) {
  const labels = built.$$(`${scope} label`).filter((el) => text(el).toLowerCase().includes(label.toLowerCase()));
  assert.equal(labels.length, 1, `${built.route}: one label "${label}" in ${scope}`);
  const id = attr(labels[0], 'for');
  assert.ok(id, `${built.route}: label "${label}" names its input`);
  return one(built, `${scope} #${id}`);
}

export const checks = [
  {
    name: 'contact form uses configured submission endpoint',
    profile: 'us',
    run() {
      const built = page('/contact');
      const form = one(built, 'form.contact-form');
      assert.match(attr(form, 'method') || '', /post/i, 'form method');
      assert.match(attr(form, 'action') || '', /\/api\/contact$/i, 'form action');
      assert.equal(attr(form, 'data-tm-form'), 'contact', 'form data-tm-form');
      assert.equal(built.$$('form.contact-form [data-tm-turnstile]').length, 1, 'one Turnstile slot in the form');
      const email = one(built, 'form.contact-form input[name="email"]');
      const phone = one(built, 'form.contact-form input[name="phone"]');
      assert.equal(attr(email, 'required'), '', 'email is required');
      assert.equal(attr(phone, 'required'), '', 'phone is required');
      assert.equal(attr(phone, 'autocomplete'), 'tel', 'phone autocomplete');
      assert.ok(
        text(one(built, 'form.contact-form #phone-help')).includes('follow up about your inquiry'),
        'phone help text',
      );
    },
  },
  {
    name: 'educator backup form asks for the school email',
    profile: 'us',
    run() {
      const built = page('/houston/educators');
      const scope = '[data-tm-klaviyo-backup="YsG3eB"]';
      const backup = one(built, scope);
      assert.equal(attr(inputByLabel(built, scope, 'School Email (edu email) *'), 'required'), '', 'school email is required');
      const buttons = built.$$(`${scope} button`)
        .filter((el) => text(el).toLowerCase().includes('sign-up for first access'));
      assert.equal(buttons.length, 1, 'one SIGN-UP FOR FIRST ACCESS button');
      assert.ok(!text(backup).includes('Msg & data rates'), 'educator backup has no SMS consent text');
    },
  },
  {
    name: 'Nashville sign-up is the staff QR page, not the free-ticket form',
    profile: 'us',
    run() {
      const built = page('/nashville/signup');
      assert.equal(attr(one(built, 'meta[name="robots"]'), 'content'), 'noindex,follow', 'robots meta');
      const headings = built.$$('h1').map(text);
      assert.ok(headings.length > 0, 'page has an h1');
      assert.deepEqual([...new Set(headings)], ['Join the Time Mission Nashville list'], 'h1 text');
      one(built, '.klaviyo-form-VyQRqf');
      assert.equal(built.$$('.klaviyo-form-XHnsxT').length, 0, 'no free-ticket form');
      assert.ok(text(one(built, '[data-tm-klaviyo-backup="VyQRqf"]')).includes('Reply STOP to unsubscribe'), 'backup SMS consent text');
    },
  },
];
