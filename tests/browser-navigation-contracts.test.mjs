import { describe, expect, it } from 'vitest';
import {
  createAnchor,
  createBrowserContext,
  createEventTarget,
  runScript,
} from './browser-contract-helpers.mjs';

describe('browser navigation contracts', () => {
  it('EU location selection preserves the active locale, query, and hash', async () => {
    const brussels = createAnchor('/nl/brussels', {
      dataset: { city: 'Brussels', tmLocationSlug: 'brussels' },
    });
    const eindhoven = createAnchor('/nl/eindhoven', {
      dataset: { city: 'Eindhoven', tmLocationSlug: 'eindhoven' },
    });
    const external = createAnchor('https://www.timemission.com/houston', {
      dataset: {
        city: 'Houston',
        tmExternalLocation: 'true',
        tmLocationSlug: 'houston',
      },
    });
    const locationButton = { ...createEventTarget(), focus() {} };
    const overlayClasses = new Set();
    const locationOverlay = {
      ...createEventTarget(),
      classList: {
        add(name) { overlayClasses.add(name); },
        remove(name) { overlayClasses.delete(name); },
      },
      contains() { return true; },
      querySelector() { return null; },
      querySelectorAll(selector) {
        return selector === 'a' ? [brussels, eindhoven, external] : [];
      },
    };
    const { context, window, document } = createBrowserContext({
      __TM_SITE_PROFILE__: {
        defaultLocale: 'en',
        locales: ['en', 'nl', 'fr', 'es'],
        localizedRoutes: true,
      },
      TM: {
        ready: Promise.resolve(),
        current: {
          id: 'eindhoven',
          slug: 'eindhoven',
          shortName: 'Eindhoven',
        },
        locations: [
          { id: 'brussels', slug: 'brussels', shortName: 'Brussels' },
          { id: 'eindhoven', slug: 'eindhoven', shortName: 'Eindhoven' },
          {
            id: 'houston',
            slug: 'houston',
            shortName: 'Houston',
            externalUrl: 'https://www.timemission.com/houston',
          },
        ],
        normalizeSlug(value) {
          return String(value || '').toLowerCase().trim().replace(/\s+/g, '-');
        },
        onChange() {
          return function unsubscribe() {};
        },
        select() {},
      },
    });
    window.location.origin = 'https://www.timemission.eu';
    window.location.pathname = '/nl/eindhoven';
    window.location.search = '?utm_source=test';
    window.location.hash = '#faq';
    context.requestAnimationFrame = window.requestAnimationFrame;
    document.getElementById = (id) => {
      if (id === 'locationBtn') return locationButton;
      if (id === 'locationDropdown') return locationOverlay;
      return null;
    };
    window.TMA11y = { inertOutside() { return () => {}; } };

    runScript('js/nav.js', context);
    await Promise.resolve();
    locationButton.dispatchEvent({ type: 'click', stopPropagation() {} });

    expect(overlayClasses.has('open')).toBe(true);
    expect(brussels.getAttribute('href')).toBe('/nl/brussels?utm_source=test#faq');
    expect(eindhoven.getAttribute('href')).toBe('/nl/eindhoven?utm_source=test#faq');
    expect(external.getAttribute('href')).toBe('https://www.timemission.com/houston');

    // From a shared page, choosing a venue opens that venue's copy of the page.
    window.location.pathname = '/nl/faq';
    locationOverlay.dispatchEvent({ type: 'click', target: locationOverlay });
    locationButton.dispatchEvent({ type: 'click', stopPropagation() {} });
    expect(brussels.getAttribute('href')).toBe('/nl/brussels/faq?utm_source=test#faq');
  });
});
