import { describe, expect, it } from 'vitest';
import { createHash, webcrypto } from 'node:crypto';
import {
  createAnchor,
  createBrowserContext,
  locationRecords,
  runScript,
} from './browser-contract-helpers.mjs';

function grantedConsentWindow(extra = {}) {
  return {
    __TM_TAGGING_CONFIG__: { consent_profile: 'us_open' },
    __TM_CONSENT_STATE__: {
      ad_storage: 'granted',
      analytics_storage: 'granted',
      ad_user_data: 'granted',
      ad_personalization: 'granted',
    },
    TM_DATA: { locations: locationRecords },
    ...extra,
  };
}

function createStorage() {
  const values = new Map();
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

function createContactForm({ location = 'houston', subject = 'booking' } = {}) {
  const attrs = new Map();
  const listeners = new Map();
  const fields = {
    location: { value: location },
    subject: { value: subject },
  };

  return {
    attrs,
    fields,
    getAttribute(name) {
      return attrs.get(name) || null;
    },
    setAttribute(name, value) {
      attrs.set(name, String(value));
    },
    querySelector(selector) {
      if (selector.includes('[name="location"]')) return fields.location;
      if (selector.includes('[name="subject"]')) return fields.subject;
      return null;
    },
    addEventListener(type, listener) {
      const bucket = listeners.get(type) || [];
      bucket.push(listener);
      listeners.set(type, bucket);
    },
    dispatch(type) {
      for (const listener of listeners.get(type) || []) listener();
    },
  };
}

function createGroupThankYouCarrier({
  locationSlug = 'orland-park',
  locationName = 'Orland Park',
  region = 'us',
  formSubject = 'corporate',
  contextSource = '',
  provider = '',
  formName = '',
} = {}) {
  return {
    dataset: {
      locationSlug,
      locationName,
      region,
      formSubject,
      contextSource,
      provider,
      formName,
    },
  };
}

function createNewsletterForm({
  emailValue = 'ada@example.com',
  firstName = 'Ada',
  lastName = 'Lovelace',
  location = 'houston',
} = {}) {
  const attrs = new Map([
    ['action', '/api/newsletter'],
    ['data-tm-form', 'newsletter'],
    ['method', 'POST'],
    ['name', 'newsletter'],
  ]);
  const listeners = new Map();
  const fields = {
    email: { value: emailValue },
    given_name: { value: firstName },
    family_name: { value: lastName },
    location: { value: location },
    marketing_opt_in: { value: 'yes' },
  };

  return {
    attrs,
    fields,
    checkValidity() {
      return true;
    },
    getAttribute(name) {
      return attrs.get(name) || null;
    },
    setAttribute(name, value) {
      attrs.set(name, String(value));
    },
    removeAttribute(name) {
      attrs.delete(name);
    },
    appendChild(child) {
      this.status = child;
    },
    querySelector(selector) {
      return selector === '[data-newsletter-status]' ? this.status : null;
    },
    reset() {
      this.wasReset = true;
    },
    addEventListener(type, listener) {
      const bucket = listeners.get(type) || [];
      bucket.push(listener);
      listeners.set(type, bucket);
    },
    dispatchSubmit() {
      const event = { preventDefault() { this.defaultPrevented = true; } };
      return Promise.all((listeners.get('submit') || []).map((listener) => listener(event)));
    },
  };
}

class FakeFormData {
  constructor(form) {
    this.fields = form.fields;
  }

  get(name) {
    return this.fields[name] ? this.fields[name].value : '';
  }

  [Symbol.iterator]() {
    return Object.entries(this.fields).map(([name, field]) => [name, field.value]).values();
  }
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

describe('analytics routing context', () => {
  it('adds location routing context to generic site events from page location', () => {
    const { context, window, document } = createBrowserContext(grantedConsentWindow());
    window.location.pathname = '/houston';
    document.body.dataset.location = 'houston';

    runScript('js/analytics.js', context);
    window.TMAnalytics.track('cta_click', { cta_id: 'hero_cta' });

    const event = window.dataLayer.find((entry) => entry && entry.event_name === 'CTA_CLICK');
    expect(event.parameters).toMatchObject({
      CTA_ID: 'hero_cta',
      LOCATION_SLUG: 'houston',
      LOCATION_NAME: 'Houston',
      REGION: 'us',
    });
  });

  it('persists contact form routing context through the thank-you success event', () => {
    const sessionStorage = createStorage();
    const form = createContactForm({ location: 'houston', subject: 'booking' });
    const { context, window, document } = createBrowserContext(grantedConsentWindow({ sessionStorage }));
    window.location.pathname = '/contact';
    document.querySelector = (selector) => {
      if (selector === 'form.contact-form') return form;
      if (selector.includes('[name="location"]')) return form.fields.location;
      if (selector.includes('[name="subject"]')) return form.fields.subject;
      return null;
    };

    runScript('js/analytics.js', context);
    runScript('js/contact-form-analytics.js', context);
    form.dispatch('submit');

    const attempt = window.dataLayer.find((entry) => entry && entry.event_name === 'CONTACT_FORM_SUBMIT_ATTEMPT');
    expect(attempt.parameters).toMatchObject({
      FORM_NAME: 'contact',
      FORM_SUBJECT: 'booking',
      LOCATION_SLUG: 'houston',
      LOCATION_NAME: 'Houston',
      REGION: 'us',
    });
    expect(attempt.parameters).not.toHaveProperty('EMAIL');
    expect(attempt.parameters).not.toHaveProperty('MESSAGE');

    window.location.pathname = '/contact-thank-you';
    delete window.TM_DATA;
    document.querySelector = () => null;
    runScript('js/contact-form-analytics.js', context);

    const success = window.dataLayer.find((entry) => entry && entry.event_name === 'CONTACT_FORM_SUBMIT_SUCCESS');
    expect(success.parameters).toMatchObject({
      FORM_NAME: 'contact',
      FORM_SUBJECT: 'booking',
      LOCATION_SLUG: 'houston',
      LOCATION_NAME: 'Houston',
      REGION: 'us',
    });
  });

  it('tracks Pipedrive group thank-you pages by location and form type', () => {
    const sessionStorage = createStorage();
    const carrier = createGroupThankYouCarrier();
    const { context, window, document } = createBrowserContext(grantedConsentWindow({ sessionStorage }));
    window.location.pathname = '/group-form-thank-you/orland-park/corporate';
    document.querySelector = (selector) => {
      if (selector === '[data-tm-group-form-thank-you]') return carrier;
      return null;
    };
    runScript('js/analytics.js', context);
    runScript('js/group-form-thank-you.js', context);
    runScript('js/group-form-thank-you.js', context);

    const successes = window.dataLayer.filter((entry) => entry && entry.event_name === 'GROUP_FORM_SUBMIT_SUCCESS');
    expect(successes).toHaveLength(1);
    expect(successes[0].parameters).toMatchObject({
      PROVIDER: 'pipedrive',
      FORM_NAME: 'pipedrive_group',
      FORM_SUBJECT: 'corporate',
      LOCATION_SLUG: 'orland-park',
      LOCATION_NAME: 'Orland Park',
      REGION: 'us',
    });
    expect(successes[0].parameters).not.toHaveProperty('EMAIL');
    expect(successes[0].parameters).not.toHaveProperty('PHONE');
    expect(successes[0].parameters).not.toHaveProperty('MESSAGE');
  });

  it('tracks Jotform group completions from the non-PII redirect context', () => {
    const sessionStorage = createStorage();
    const carrier = createGroupThankYouCarrier({ contextSource: 'query' });
    const { context, window, document } = createBrowserContext(grantedConsentWindow({ sessionStorage }));
    window.location.origin = 'https://www.timemission.com';
    window.location.pathname = '/group-form-thank-you/jotform';
    window.location.search = '?location=Mt%20Prospect&source=https%3A%2F%2Fwww.timemission.com%2Fgroups%2Finquire%2Fmount-prospect%2Fcorporate';
    document.querySelector = (selector) => {
      if (selector === '[data-tm-group-form-thank-you]') return carrier;
      return null;
    };

    runScript('js/analytics.js', context);
    runScript('js/group-form-thank-you.js', context);
    runScript('js/group-form-thank-you.js', context);

    const successes = window.dataLayer.filter((entry) => entry && entry.event_name === 'GROUP_FORM_SUBMIT_SUCCESS');
    expect(successes).toHaveLength(1);
    expect(successes[0].parameters).toMatchObject({
      PROVIDER: 'jotform',
      FORM_NAME: 'jotform_group',
      FORM_SUBJECT: 'corporate',
      LOCATION_SLUG: 'mount-prospect',
      LOCATION_NAME: 'Mount Prospect',
      REGION: 'us',
    });
    expect(successes[0].parameters).not.toHaveProperty('EMAIL');
    expect(successes[0].parameters).not.toHaveProperty('PHONE');
    expect(successes[0].parameters).not.toHaveProperty('MESSAGE');
  });

  it.each([
    ['Houston', 'houston'],
    ['Philadelphia', 'philadelphia'],
    ['Dallas', 'dallas'],
    ['Nashville', 'nashville'],
  ])('accepts the new franchise Jotform redirect context for %s', (locationName, locationSlug) => {
    const sessionStorage = createStorage();
    const carrier = createGroupThankYouCarrier({ contextSource: 'query' });
    const { context, window, document } = createBrowserContext(grantedConsentWindow({ sessionStorage }));
    window.location.origin = 'https://www.timemission.com';
    window.location.pathname = '/group-form-thank-you/jotform';
    window.location.search = `?location=${encodeURIComponent(locationName)}&source=${encodeURIComponent(`https://www.timemission.com/groups/inquire/${locationSlug}/corporate`)}`;
    document.querySelector = (selector) => {
      if (selector === '[data-tm-group-form-thank-you]') return carrier;
      return null;
    };
    runScript('js/analytics.js', context);
    runScript('js/group-form-thank-you.js', context);
    runScript('js/group-form-thank-you.js', context);

    const success = window.dataLayer.find((entry) => entry && entry.event_name === 'GROUP_FORM_SUBMIT_SUCCESS');
    expect(success.parameters).toMatchObject({
      PROVIDER: 'jotform',
      FORM_SUBJECT: 'corporate',
      LOCATION_SLUG: locationSlug,
      LOCATION_NAME: locationName,
    });
  });

  function jotformThankYouSuccess(locationName, sourcePath) {
    const sessionStorage = createStorage();
    const carrier = createGroupThankYouCarrier({ contextSource: 'query' });
    const { context, window, document } = createBrowserContext(grantedConsentWindow({ sessionStorage }));
    window.location.origin = 'https://www.timemission.com';
    window.location.pathname = '/group-form-thank-you/jotform';
    window.location.search = `?location=${encodeURIComponent(locationName)}&source=${encodeURIComponent(`https://www.timemission.com${sourcePath}`)}`;
    document.querySelector = (selector) => {
      if (selector === '[data-tm-group-form-thank-you]') return carrier;
      return null;
    };
    runScript('js/analytics.js', context);
    runScript('js/group-form-thank-you.js', context);
    return window.dataLayer.find((entry) => entry && entry.event_name === 'GROUP_FORM_SUBMIT_SUCCESS');
  }

  it.each(['team-building', 'youth-groups', 'family-gatherings', 'date-night', 'bus-tours'])(
    'tracks a Jotform completion for the %s inquiry',
    (formKey) => {
      const success = jotformThankYouSuccess('Houston', `/groups/inquire/houston/${formKey}`);
      expect(success?.parameters).toMatchObject({
        PROVIDER: 'jotform',
        FORM_SUBJECT: formKey,
        LOCATION_SLUG: 'houston',
      });
    },
  );

  it('ignores a Jotform redirect from an unknown inquiry type', () => {
    expect(jotformThankYouSuccess('Houston', '/groups/inquire/houston/escape-rooms')).toBeUndefined();
  });

  it('distinguishes the group-form telephone link from other phone clicks', () => {
    const { context, window, document } = createBrowserContext(grantedConsentWindow());
    document.body.dataset.location = 'manassas';
    const anchor = createAnchor('tel:+18137735250', {
      attrs: { 'data-tm-analytics-cta': 'group_form_phone' },
    });

    runScript('js/analytics.js', context);
    document.dispatchEvent({
      type: 'click',
      target: {
        closest(selector) {
          return selector === 'a[href]' ? anchor : null;
        },
      },
    });

    const phoneClick = window.dataLayer.find((entry) => entry && entry.event_name === 'PHONE_CLICK');
    expect(phoneClick.parameters).toMatchObject({
      CTA_ID: 'group_form_phone',
      LINK_PATH: 'tel',
      LOCATION_SLUG: 'manassas',
    });
  });

  it('tracks press coverage partner clicks without URL query data', () => {
    const { context, window, document } = createBrowserContext(grantedConsentWindow());
    window.location.pathname = '/press/in-the-news';
    const anchor = createAnchor(
      'https://www.masslive.com/boston/story.html?auth=secret#gallery',
      {
        attrs: {
          'data-tm-analytics-content-id': 'masslive-boston-opening-2027',
          'data-tm-analytics-event': 'press_coverage_click',
          'data-tm-analytics-link-surface': 'thumbnail',
          'data-tm-analytics-partner': 'MassLive',
        },
      },
    );

    runScript('js/analytics.js', context);
    document.dispatchEvent({
      type: 'click',
      target: {
        closest(selector) {
          return selector === 'a[href]' ? anchor : null;
        },
      },
    });

    const pressClick = window.dataLayer.find(
      (entry) => entry && entry.event_name === 'PRESS_COVERAGE_CLICK',
    );
    expect(pressClick.parameters).toMatchObject({
      CONTENT_ID: 'masslive-boston-opening-2027',
      LINK_PATH: 'https://www.masslive.com/boston/story.html',
      LINK_SURFACE: 'thumbnail',
      PARTNER_NAME: 'MassLive',
    });
    expect(JSON.stringify(pressClick)).not.toContain('auth=secret');
  });

  it('pushes newsletter registrations to GTM with hashed user data after accepted submission', async () => {
    const form = createNewsletterForm();
    const redirects = [];
    const fetchCalls = [];
    const { context, window, document } = createBrowserContext(grantedConsentWindow({
      crypto: webcrypto,
      FormData: FakeFormData,
      fetch(url, init) {
        fetchCalls.push({ init, url });
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true }),
        });
      },
      setTimeout(callback) {
        callback();
        return 1;
      },
    }));
    window.location.pathname = '/groups/birthdays';
    window.location.assign = (url) => redirects.push(url);
    document.querySelectorAll = (selector) => (selector === 'form[data-tm-form="newsletter"]' ? [form] : []);
    context.FormData = FakeFormData;
    context.TextEncoder = TextEncoder;
    context.fetch = window.fetch;

    runScript('js/form-registration-tracking.js', context);
    await form.dispatchSubmit();

    expect(fetchCalls).toHaveLength(1);
    expect(fetchCalls[0].url).toBe('/api/newsletter');
    expect(fetchCalls[0].init.headers).toMatchObject({ accept: 'application/json' });
    // The server only reads URL-encoded or JSON bodies.
    expect(fetchCalls[0].init.body).toBeInstanceOf(URLSearchParams);
    expect(fetchCalls[0].init.body.get('email')).toBe('ada@example.com');
    // /contact-thank-you counts a contact form lead, so a signup is confirmed on the form.
    expect(redirects).toEqual([]);
    expect(form.status.textContent).toBe("You're signed up. Thank you!");
    expect(form.wasReset).toBe(true);

    const event = window.dataLayer.find((entry) => entry && entry.event_name === 'COMPLETE_REGISTRATION');
    expect(event).toMatchObject({
      event: 'COMPLETE_REGISTRATION',
      conversion_source: 'site_form',
      form_name: 'newsletter',
      ga4_event_name: 'complete_registration',
      standard_event_name: 'CompleteRegistration',
    });
    expect(event.parameters).toMatchObject({
      FORM_NAME: 'newsletter',
      LOCATION_SLUG: 'houston',
      PAGE_PATH: '/groups/birthdays',
    });
    expect(event.user_data).toMatchObject({
      sha256_email_address: sha256('ada@example.com'),
      sha256_first_name: sha256('ada'),
      sha256_last_name: sha256('lovelace'),
    });
    expect(JSON.stringify(event)).not.toContain('ada@example.com');
    expect(JSON.stringify(event)).not.toContain('Lovelace');
  });

  it('tracks every completed Klaviyo form with stable form identity and no submitted metadata', () => {
    const formElement = {
      getAttribute(name) {
        return name === 'data-tm-form-name' ? 'educator_appreciation' : null;
      },
    };
    const { context, window, document } = createBrowserContext(grantedConsentWindow({
      crypto: webcrypto,
    }));
    window.location.pathname = '/houston/educators';
    document.body.dataset.location = 'houston';
    document.querySelector = (selector) => (
      selector === '[data-tm-klaviyo-form-id="YsG3eB"]' ? formElement : null
    );

    runScript('js/form-registration-tracking.js', context);
    window.dispatchEvent({
      type: 'klaviyoForms',
      detail: {
        type: 'submit',
        formId: 'YsG3eB',
        formVersionId: 'variant-b',
        metaData: {
          email: 'private@example.com',
          phone_number: '+15555550123',
        },
      },
    });

    const event = window.dataLayer.find((entry) => (
      entry && entry.event_name === 'COMPLETE_REGISTRATION'
    ));
    expect(event).toMatchObject({
      event: 'COMPLETE_REGISTRATION',
      conversion_source: 'klaviyo_form',
      form_id: 'YsG3eB',
      form_name: 'educator_appreciation',
      form_version_id: 'variant-b',
      standard_event_name: 'CompleteRegistration',
    });
    expect(event.parameters).toMatchObject({
      FORM_ID: 'YsG3eB',
      FORM_NAME: 'educator_appreciation',
      FORM_VERSION_ID: 'variant-b',
      LOCATION_SLUG: 'houston',
      PAGE_PATH: '/houston/educators',
      PROVIDER: 'klaviyo',
    });
    expect(JSON.stringify(event)).not.toContain('private@example.com');
    expect(JSON.stringify(event)).not.toContain('+15555550123');
  });

  it('tracks Klaviyo backup signups as the same Klaviyo form registration', () => {
    const formElement = {
      getAttribute(name) {
        return name === 'data-tm-form-name' ? 'dallas_ticket_signup' : null;
      },
    };
    const { context, window, document } = createBrowserContext(grantedConsentWindow());
    window.location.pathname = '/dallas/signup';
    document.body.dataset.location = 'dallas';
    document.querySelector = (selector) => (
      selector === '[data-tm-klaviyo-form-id="QYqsMS"]' ? formElement : null
    );

    runScript('js/form-registration-tracking.js', context);
    window.dispatchEvent({ type: 'tm:klaviyo-backup-submit', detail: { formId: 'QYqsMS' } });

    const events = window.dataLayer.filter((entry) => (
      entry && entry.event_name === 'COMPLETE_REGISTRATION'
    ));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      event: 'COMPLETE_REGISTRATION',
      conversion_source: 'klaviyo_form',
      form_id: 'QYqsMS',
      form_name: 'dallas_ticket_signup',
      ga4_event_name: 'complete_registration',
      standard_event_name: 'CompleteRegistration',
    });
    expect(events[0].parameters).toMatchObject({
      FORM_ID: 'QYqsMS',
      FORM_NAME: 'dallas_ticket_signup',
      LOCATION_SLUG: 'dallas',
      PAGE_PATH: '/dallas/signup',
      PROVIDER: 'klaviyo_backup',
    });
  });

  it('distinguishes unannotated Klaviyo forms and ignores non-completion activity', () => {
    const { context, window } = createBrowserContext(grantedConsentWindow());

    runScript('js/form-registration-tracking.js', context);
    window.dispatchEvent({
      type: 'klaviyoForms',
      detail: { type: 'stepSubmit', formId: 'First1' },
    });
    window.dispatchEvent({
      type: 'klaviyoForms',
      detail: { type: 'submit', formId: 'First1' },
    });
    window.dispatchEvent({
      type: 'klaviyoForms',
      detail: { type: 'submit', formId: 'Second2' },
    });

    const events = window.dataLayer.filter((entry) => (
      entry && entry.event_name === 'COMPLETE_REGISTRATION'
    ));
    expect(events).toHaveLength(2);
    expect(events.map((event) => ({
      formId: event.parameters.FORM_ID,
      formName: event.parameters.FORM_NAME,
    }))).toEqual([
      { formId: 'First1', formName: 'klaviyo_First1' },
      { formId: 'Second2', formName: 'klaviyo_Second2' },
    ]);
  });

});
