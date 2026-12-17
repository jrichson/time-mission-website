import { describe, expect, it } from 'vitest';
import {
  createAnchor,
  createBrowserContext,
  groupTypes,
  locationDoc,
  locationRecords,
  runScript,
} from './browser-contract-helpers.mjs';

describe('browser booking contracts', () => {
  it('uses event-specific group package URLs and inquiry labels when configured', () => {
    const { context, window } = createBrowserContext();
    runScript('js/booking-journey.js', context);

    const location = {
      id: 'philadelphia',
      slug: 'philadelphia',
      bookingProvider: 'roller',
      rollerCheckoutUrl: 'https://book.philadelphia.timemission.com/tickets',
      groupCheckoutUrls: {
        birthdays: 'https://book.philadelphia.timemission.com/birthdaypackage/en-us/products',
        holidays: 'https://book.philadelphia.timemission.com/holidayparty/en-us/products',
      },
      groupInquiryLabels: {
        birthdays: '25+ Group Inquire',
        holidays: '25+ Group Inquire',
      },
    };

    expect(window.TMBookingJourney.resolveIntent({
      kind: 'group-tickets',
      groupType: 'birthdays',
      location,
    })).toMatchObject({
      href: location.groupCheckoutUrls.birthdays,
      presentation: 'roller',
      usesRollerCheckout: true,
    });
    expect(window.TMBookingJourney.resolveLocationDestination(location, {
      kind: 'group-tickets',
      groupType: 'holidays',
    })).toBe(location.groupCheckoutUrls.holidays);
    expect(window.TMBookingJourney.resolveGroupInquiryLabel(location, 'birthdays', 'Inquire Now'))
      .toBe('25+ Group Inquire');
    expect(window.TMBookingJourney.resolveGroupInquiryLabel(location, 'corporate', 'Plan An Event'))
      .toBe('Plan An Event');
  });

  it('keeps a coded Roller campaign URL in the on-page checkout provider', () => {
    const { context, window } = createBrowserContext();
    runScript('js/booking-journey.js', context);

    const campaignUrl = 'https://ecom.roller.app/TimeMissionHouston/onlinecheckout/en-US/products?code=SCHOOLNIGHT';
    const campaignCta = createAnchor('#');
    campaignCta.setAttribute('data-tm-booking-url', campaignUrl);
    campaignCta.setAttribute('data-tm-booking-kind', 'tickets');
    campaignCta.setAttribute('data-tm-booking-presentation', 'roller');
    campaignCta.setAttribute('data-tm-location', 'houston');

    const intent = window.TMBookingJourney.resolveIntent({
      currentTarget: campaignCta,
      kind: 'tickets',
      locationId: 'houston',
      location: {
        id: 'houston',
        slug: 'houston',
        bookingProvider: 'roller',
        rollerCheckoutUrl: 'https://book.houston.timemission.com/timemissionhouston/onlinecheckout/en-us/home',
      },
      resolveHref: true,
    });

    expect(intent).toMatchObject({
      href: campaignUrl,
      presentation: 'roller',
      usesRollerCheckout: true,
    });
    expect(window.TMBookingJourney.resolveNavigationAction(intent)).toMatchObject({
      provider: 'roller',
      href: campaignUrl,
    });
  });

  it('forwards a landing-page promo code to the Roller checkout only', () => {
    const { context, window } = createBrowserContext();
    window.location.search = '?code=OPEN50&utm_source=meta';
    runScript('js/booking-journey.js', context);

    const eindhoven = {
      id: 'eindhoven',
      slug: 'eindhoven',
      bookingProvider: 'roller',
      rollerCheckoutUrl: 'https://ecom.roller.app/timemissioneindhoven/onlinecheckout/en/products',
    };
    expect(window.TMBookingJourney.resolveIntent({ kind: 'tickets', location: eindhoven })).toMatchObject({
      href: 'https://ecom.roller.app/timemissioneindhoven/onlinecheckout/en/products?code=OPEN50',
      presentation: 'roller',
    });

    const lincoln = {
      id: 'lincoln',
      slug: 'lincoln',
      bookingUrl: 'https://bookings.clubspeed.com/R1/R1LINCOLN?filters=959',
    };
    expect(window.TMBookingJourney.resolveIntent({ kind: 'tickets', location: lincoln }).href)
      .toBe('https://bookings.clubspeed.com/R1/R1LINCOLN?filters=959&utm_source=meta');

    const campaignUrl = 'https://ecom.roller.app/TimeMissionHouston/onlinecheckout/en-US/products?code=SCHOOLNIGHT';
    const campaignCta = createAnchor('#');
    campaignCta.setAttribute('data-tm-booking-url', campaignUrl);
    campaignCta.setAttribute('data-tm-booking-presentation', 'roller');
    expect(window.TMBookingJourney.resolveIntent({
      currentTarget: campaignCta,
      kind: 'tickets',
      location: { id: 'houston', slug: 'houston', bookingProvider: 'roller', rollerCheckoutUrl: campaignUrl },
    }).href).toBe(campaignUrl);
  });

  it('opens the Roller checkout in the page language', () => {
    const eindhoven = {
      id: 'eindhoven',
      slug: 'eindhoven',
      bookingUrl: 'https://ecom.roller.app/timemissioneindhoven/onlinecheckout/en/products',
    };
    const profile = { localizedRoutes: true, locales: ['en', 'nl', 'fr', 'es'], defaultLocale: 'en' };
    const brussels = {
      id: 'brussels',
      slug: 'brussels',
      bookingUrl: 'https://ecom.roller.app/terminal1/timemission/nl/products',
    };
    const houstonCampaign = {
      id: 'houston',
      slug: 'houston',
      bookingUrl: 'https://ecom.roller.app/TimeMissionHouston/onlinecheckout/en-US/products',
    };
    const resolveOn = (pathname, search = '', location = eindhoven) => {
      const { context, window } = createBrowserContext({ __TM_SITE_PROFILE__: profile });
      window.location.pathname = pathname;
      window.location.search = search;
      runScript('js/navigation-context.js', context);
      runScript('js/booking-journey.js', context);
      return window.TMBookingJourney.resolveIntent({ kind: 'tickets', location }).href;
    };

    expect(resolveOn('/fr/brussels', '', brussels))
      .toBe('https://ecom.roller.app/terminal1/timemission/fr/products');
    expect(resolveOn('/brussels', '', brussels))
      .toBe('https://ecom.roller.app/terminal1/timemission/en/products');
    expect(resolveOn('/houston', '', houstonCampaign)).toBe(houstonCampaign.bookingUrl);

    expect(resolveOn('/nl/eindhoven'))
      .toBe('https://ecom.roller.app/timemissioneindhoven/onlinecheckout/nl/products');
    expect(resolveOn('/nl/eindhoven', '?code=ANYCODE'))
      .toBe('https://ecom.roller.app/timemissioneindhoven/onlinecheckout/nl/products?code=ANYCODE');
    expect(resolveOn('/fr/eindhoven'))
      .toBe('https://ecom.roller.app/timemissioneindhoven/onlinecheckout/fr/products');
    expect(resolveOn('/eindhoven')).toBe(eindhoven.bookingUrl);
  });

  it('keeps a localized Roller CTA in the on-page checkout when clicked', () => {
    const { context, window } = createBrowserContext({
      __TM_SITE_PROFILE__: { localizedRoutes: true, locales: ['en', 'nl'], defaultLocale: 'en' },
    });
    window.location.pathname = '/nl/eindhoven';
    runScript('js/navigation-context.js', context);
    runScript('js/booking-journey.js', context);

    const eindhoven = {
      id: 'eindhoven',
      slug: 'eindhoven',
      bookingProvider: 'roller',
      rollerCheckoutUrl: 'https://ecom.roller.app/timemissioneindhoven/onlinecheckout/en/products',
    };
    const cta = createAnchor('#');
    cta.setAttribute('data-tm-booking-url', 'https://ecom.roller.app/timemissioneindhoven/onlinecheckout/nl/products');
    expect(window.TMBookingJourney.resolveIntent({
      currentTarget: cta,
      kind: 'tickets',
      location: eindhoven,
      resolveHref: false,
    })).toMatchObject({
      href: 'https://ecom.roller.app/timemissioneindhoven/onlinecheckout/nl/products',
      presentation: 'roller',
    });
  });

  it('keeps a promo-coded Roller CTA in the on-page checkout when clicked', () => {
    const { context, window } = createBrowserContext();
    window.location.search = '?code=OPEN50&utm_source=meta';
    runScript('js/booking-journey.js', context);

    const eindhoven = {
      id: 'eindhoven',
      slug: 'eindhoven',
      bookingProvider: 'roller',
      rollerCheckoutUrl: 'https://ecom.roller.app/timemissioneindhoven/onlinecheckout/en/products',
    };
    const rendered = window.TMBookingJourney.resolveOutcome({ kind: 'tickets', location: eindhoven });
    const cta = createAnchor('#');
    cta.setAttribute('data-tm-booking-url', rendered.cta.bookingUrl);
    cta.setAttribute('data-tm-booking-kind', 'tickets');
    cta.setAttribute('data-tm-location', 'eindhoven');

    const clicked = window.TMBookingJourney.resolveOutcome({
      currentTarget: cta,
      kind: 'tickets',
      location: eindhoven,
      resolveHref: false,
    });
    expect(clicked.intent).toMatchObject({
      href: 'https://ecom.roller.app/timemissioneindhoven/onlinecheckout/en/products?code=OPEN50',
      presentation: 'roller',
    });
    expect(clicked.action.provider).toBe('roller');
  });

  it('forwards a promo code to a Roller checkout opened as a direct link', () => {
    const { context, window } = createBrowserContext();
    window.location.search = '?code=OPEN50&utm_source=meta';
    runScript('js/booking-journey.js', context);

    // iDEAL fails inside the overlay, so Eindhoven links straight to the checkout page.
    const eindhoven = {
      id: 'eindhoven',
      slug: 'eindhoven',
      bookingUrl: 'https://ecom.roller.app/timemissioneindhoven/onlinecheckout/en/products',
    };
    const outcome = window.TMBookingJourney.resolveOutcome({ kind: 'tickets', location: eindhoven });
    expect(outcome.intent.presentation).toBe('link');
    expect(new URL(outcome.intent.href).searchParams.get('code')).toBe('OPEN50');
    expect(outcome.action.provider).toBe('link');
  });

  it('lets embedded Roller promo CTAs reach the booking controller', () => {
    const { context, document, window } = createBrowserContext();
    runScript('js/page-houston-promo-after.js', context);

    const campaignCta = createAnchor(
      'https://ecom.roller.app/TERMINAL1/timemission/nl-BE/products?code=SCHOOL20',
      {
        attrs: {
          'data-tm-booking-trigger': '',
          'data-tm-promo-cta': 'back_to_school_book_now',
        },
        closestSelectors: ['[data-tm-promo-cta]'],
      },
    );
    let prevented = false;

    document.dispatchEvent({
      type: 'click',
      target: campaignCta,
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      preventDefault() { prevented = true; },
    });

    expect(prevented).toBe(false);
    expect(window.location.href).toBe('');
  });

  it('orders browser ticket options by the active deployment region', () => {
    const { context, window } = createBrowserContext({
      __TM_SITE_PROFILE__: { internalRegion: 'europe' },
    });
    runScript('js/booking-journey.js', context);
    runScript('js/location-catalog-view.js', context);

    const options = window.TMLocationViews.listTicketOptions([
      {
        id: 'houston', slug: 'houston', shortName: 'Houston', region: 'us', status: 'open',
        address: { city: 'Houston', state: 'TX', country: 'United States' },
      },
      {
        id: 'eindhoven', slug: 'eindhoven', shortName: 'Eindhoven', region: 'europe', status: 'coming-soon',
        address: { city: 'Eindhoven', state: '', country: 'Netherlands' },
      },
      {
        id: 'antwerp', slug: 'antwerp', shortName: 'Antwerp', region: 'europe', status: 'open',
        address: { city: 'Antwerp', state: '', country: 'Belgium' },
      },
    ]);

    expect(options.map((option) => option.value)).toEqual(['antwerp', 'eindhoven', 'houston']);
  });

  it('LocationContext delegates booking URL decisions to TMBooking after both scripts load', async () => {
    const { context, window } = createBrowserContext({
      TM_DATA: {
        locations: [
          {
            id: 'manassas',
            slug: 'manassas',
            status: 'open',
            rollerCheckoutUrl: 'https://checkout.example/manassas',
            groupCheckoutUrl: 'https://checkout.example/manassas-groups',
            bookingUrl: 'https://fallback.example/manassas',
            giftCardUrl: 'https://gift.example/manassas',
            groupFormUrls: {
              corporate: 'https://forms.example/manassas-corporate',
              birthdays: 'https://forms.example/manassas-birthdays',
            },
            waiverUrl: 'https://waiver.example/manassas',
          },
          {
            id: 'houston',
            slug: 'houston',
            shortName: 'Houston',
            region: 'us',
            status: 'open',
            address: {
              city: 'Houston',
              state: 'TX',
              country: 'United States',
            },
            bookingUrl: 'https://checkout.example/houston',
            rollerCheckoutUrl: 'https://checkout.example/houston',
            giftCardUrl: '',
            groupFormUrls: {},
          },
          {
            id: 'antwerp',
            slug: 'antwerp',
            shortName: 'Antwerp',
            region: 'europe',
            status: 'open',
            externalUrl: 'https://timemission.eu/antwerp',
            navLabel: 'Belgium – Antwerp',
            bookingUrl: 'https://experience.example/antwerp',
            groupFormUrls: {
              corporate: 'https://experience.example/antwerp-corporate',
            },
          },
          {
            id: 'brussels',
            slug: 'brussels',
            shortName: 'Brussels',
            region: 'europe',
            status: 'open',
            externalUrl: 'https://timemission.eu/brussels',
            navLabel: 'Belgium – Brussels',
            bookingUrl: 'https://timemission.eu/brussels',
            giftCardUrl: '',
            groupFormUrls: {},
          },
          {
            id: 'edison',
            slug: 'edison',
            name: 'Time Mission Edison',
            shortName: 'Edison',
            region: 'us',
            status: 'coming-soon',
            externalUrl: 'https://www.superchargednj.com/',
            navLabel: 'NJ – Edison',
            bookingUrl: '',
            giftCardUrl: '',
            groupFormUrls: {},
          },
          {
            id: 'west-nyack',
            slug: 'west-nyack',
            status: 'open',
            bookingProvider: 'briq',
            bookingUrl: 'https://timemission-palisades.briqbookings.com',
            briqWidget: {
              domain: 'timemission-palisades',
            },
            giftCardUrl: 'https://timemission-palisades.briqbookings.com',
            groupFormUrls: {
              corporate: 'https://timemission-palisades.briqbookings.com',
              'private-events': 'https://timemission-palisades.briqbookings.com',
            },
          },
          {
            id: 'dallas',
            slug: 'dallas',
            status: 'coming-soon',
            bookingUrl: 'https://ecom.roller.app/TimeMissiondallas/onlinecheckout/en-US/products',
            giftCardUrl: '',
            groupFormUrls: {},
          },
          {
            id: 'nashville',
            slug: 'nashville',
            status: 'coming-soon',
            bookingUrl: '',
            giftCardUrl: '',
            groupFormUrls: {},
          },
        ],
      },
    });

    runScript('js/booking-journey.js', context);
    runScript('js/location-catalog-view.js', context);
    runScript('js/locations.js', context);
    runScript('js/booking-frame.js', context);
    runScript('js/booking-provider-briq.js', context);
    runScript('js/booking-navigation-adapters.js', context);
    runScript('js/booking-controller.js', context);
    await Promise.resolve();
    await Promise.resolve();

    expect(window.TMBooking.getDestination({ kind: 'tickets', locationId: 'manassas' }))
      .toBe('https://checkout.example/manassas');
    expect(window.TMBooking.resolveIntent({ kind: 'tickets', locationId: 'manassas' }))
      .toMatchObject({
        href: 'https://checkout.example/manassas',
        presentation: 'roller',
        usesRollerCheckout: true,
      });
    expect(window.TMBooking.getDestination({ kind: 'tickets', locationId: 'manassas' }))
      .toBe('https://checkout.example/manassas');
    expect(window.LocationContext.getOverlayView('manassas').cta)
      .toMatchObject({
        href: '#',
        bookingUrl: 'https://checkout.example/manassas',
        trigger: true,
        externalLocation: false,
      });
    const manassasCta = createAnchor('#');
    window.TMBookingJourney.applyCtaView(manassasCta, window.LocationContext.getOverlayView('manassas').cta);
    expect(manassasCta.getAttribute('data-tm-booking-trigger')).toBe('');
    expect(manassasCta.getAttribute('data-tm-booking-url')).toBe('https://checkout.example/manassas');
    expect(manassasCta.getAttribute('data-tm-location')).toBe('manassas');
    expect(manassasCta.getAttribute('target')).toBeNull();
    expect(manassasCta.getAttribute('rel')).toBeNull();
    expect(window.TMBooking.getDestination({ kind: 'gift-cards', locationId: 'manassas' }))
      .toBe('https://gift.example/manassas');
    expect(window.TMBooking.getDestination({
      kind: 'groups',
      groupType: 'corporate',
      locationId: 'manassas',
    })).toBe('https://forms.example/manassas-corporate');
    expect(window.TMBooking.getDestination({
      kind: 'group-tickets',
      locationId: 'manassas',
    })).toBe('https://checkout.example/manassas-groups');
    expect(window.TMBooking.resolveIntent({
      kind: 'group-tickets',
      locationId: 'manassas',
    })).toMatchObject({
      href: 'https://checkout.example/manassas-groups',
      presentation: 'roller',
      usesRollerCheckout: true,
    });
    expect(window.TMBookingJourney.ctaAttributesForIntent(window.TMBooking.resolveIntent({
      kind: 'group-tickets',
      locationId: 'manassas',
    }))).toMatchObject({
      href: '#',
      bookingUrl: 'https://checkout.example/manassas-groups',
      trigger: true,
    });
    const manassasGroupIntent = window.TMBooking.resolveIntent({
      kind: 'groups',
      groupType: 'corporate',
      locationId: 'manassas',
    });
    const manassasGroupCta = createAnchor('#');
    window.TMBookingJourney.applyCtaView(
      manassasGroupCta,
      window.TMBookingJourney.ctaAttributesForIntent(manassasGroupIntent),
    );
    expect(manassasGroupCta.getAttribute('target')).toBe('_blank');
    expect(manassasGroupCta.getAttribute('rel')).toBe('noopener');
    expect(window.TMBooking.getDestination({
      kind: 'groups',
      groupType: 'birthdays',
      locationId: 'manassas',
    }))
      .toBe('https://forms.example/manassas-birthdays');
    expect(window.TMBooking.getDestination({ kind: 'waiver', locationId: 'manassas' }))
      .toBe('https://waiver.example/manassas');
    window.TMBooking.navigate({
      source: 'waiver_test',
      href: 'https://waiver.example/manassas',
      kind: 'waiver',
      locationId: 'manassas',
      event: { preventDefault() {} },
    });
    expect(window.openCalls.at(-1)).toEqual({
      features: 'noopener',
      target: '_blank',
      url: 'https://waiver.example/manassas',
    });
    expect(window.location.href).toBe('');
    expect(window.TMBooking.getDestination({ kind: 'tickets', locationId: 'houston' }))
      .toBe('https://checkout.example/houston');
    expect(window.TMBooking.getDestination({ kind: 'group-tickets', locationId: 'houston' }))
      .toBe('https://checkout.example/houston');
    expect(window.TMBooking.resolveIntent({ kind: 'group-tickets', locationId: 'houston' }))
      .toMatchObject({
        href: 'https://checkout.example/houston',
        presentation: 'roller',
        usesRollerCheckout: true,
      });
    expect(window.LocationContext.getLocationView('houston'))
      .toMatchObject({
        hoursText: '',
        openingLabel: '',
      });
    expect(window.LocationContext.listTicketOptions().find((opt) => opt.value === 'houston')?.label)
      .toBe('TX – Houston');
    expect(window.LocationContext.listTicketOptions().find((opt) => opt.value === 'antwerp')?.label)
      .toBe('Belgium – Antwerp');
    expect(window.LocationContext.listTicketOptions().find((opt) => opt.value === 'brussels')?.label)
      .toBe('Belgium – Brussels');
    expect(window.TMBooking.getDestination({ kind: 'groups', locationId: 'houston' }))
      .toBe('');
    expect(window.TMBooking.getDestination({ kind: 'gift-cards', locationId: 'houston' }))
      .toBe('');
    expect(window.TMBooking.getDestination({ kind: 'waiver', locationId: 'houston' }))
      .toBe('');
    expect(window.TMBooking.getDestination({ kind: 'tickets', locationId: 'antwerp' }))
      .toBe('https://timemission.eu/antwerp');
    expect(window.TMBooking.resolveIntent({ kind: 'tickets', locationId: 'antwerp' }))
      .toMatchObject({
        href: 'https://timemission.eu/antwerp',
        presentation: 'external-site',
        externalLocationSite: true,
      });
    expect(window.TMBooking.getDestination({
      kind: 'groups',
      groupType: 'corporate',
      locationId: 'antwerp',
    }))
      .toBe('https://timemission.eu/antwerp');
    expect(window.TMBooking.getDestination({ kind: 'gift-cards', locationId: 'antwerp' }))
      .toBe('https://timemission.eu/antwerp');
    expect(window.LocationContext.getOverlayView('antwerp').cta)
      .toMatchObject({
        href: 'https://timemission.eu/antwerp',
        bookingUrl: '',
        trigger: false,
        externalLocation: true,
      });
    expect(window.TMBooking.getDestination({ kind: 'tickets', locationId: 'brussels' }))
      .toBe('https://timemission.eu/brussels');
    expect(window.LocationContext.getOverlayView('brussels').cta)
      .toMatchObject({
        href: 'https://timemission.eu/brussels',
        bookingUrl: '',
        trigger: false,
        externalLocation: true,
      });
    expect(window.TMBooking.getDestination({ kind: 'tickets', locationId: 'edison' }))
      .toBe('https://www.superchargednj.com/');
    expect(window.LocationContext.getOverlayView('edison'))
      .toMatchObject({
        bookLabelKey: 'location.visitLocationSite',
        bookLabelFallback: 'Visit Location Site',
        cta: {
          href: 'https://www.superchargednj.com/',
          bookingUrl: '',
          trigger: false,
          externalLocation: true,
        },
      });
    window.localStorage.setItem('tm_location', 'antwerp');
    window.LocationContext.select('antwerp');
    expect(window.LocationContext.getCurrent()?.slug).toBe('antwerp');
    expect(window.LocationContext.getSavedSlug()).toBe('');
    expect(window.localStorage.getItem('tm_location')).toBeNull();
    expect(window.TMBooking.getDestination({ kind: 'tickets', locationId: 'west-nyack' }))
      .toBe('#briq-widget-container');
    expect(window.TMBooking.getDestination({ kind: 'group-tickets', locationId: 'west-nyack' }))
      .toBe('#briq-widget-container');
    expect(window.TMBooking.resolveIntent({ kind: 'tickets', locationId: 'west-nyack' }))
      .toMatchObject({
        href: '#briq-widget-container',
        presentation: 'briq-widget',
        usesBriqWidget: true,
      });
    expect(window.TMBooking.getDestination({
      kind: 'groups',
      groupType: 'corporate',
      locationId: 'west-nyack',
    }))
      .toBe('#briq-widget-container');
    expect(window.TMBooking.getDestination({
      kind: 'groups',
      groupType: 'private-events',
      locationId: 'west-nyack',
    }))
      .toBe('#briq-widget-container');
    expect(window.TMBooking.resolveIntent({
      kind: 'groups',
      groupType: 'private-events',
      locationId: 'west-nyack',
    }))
      .toMatchObject({
        href: '#briq-widget-container',
        presentation: 'briq-widget',
        usesBriqWidget: true,
      });
    expect(window.LocationContext.getOverlayView('west-nyack').cta)
      .toMatchObject({
        href: '#',
        bookingUrl: '#briq-widget-container',
        trigger: true,
      });
    expect(window.TMBooking.getDestination({ kind: 'tickets', locationId: 'dallas' }))
      .toBe('https://ecom.roller.app/TimeMissiondallas/onlinecheckout/en-US/products');
    expect(window.TMBooking.getDestination({ kind: 'group-tickets', locationId: 'dallas' }))
      .toBe('https://ecom.roller.app/TimeMissiondallas/onlinecheckout/en-US/products');
    expect(window.TMBooking.getDestination({ kind: 'tickets', locationId: 'nashville' }))
      .toBe('/contact#location=nashville&type=updates');
    expect(window.TMBooking.getDestination({ kind: 'groups', groupType: 'corporate', locationId: 'dallas' }))
      .toBe('');
    expect(window.TMBooking.getDestination({ kind: 'gift-cards', locationId: 'dallas' }))
      .toBe('');
    expect(window.TMBooking.getDestination({ kind: 'waiver', locationId: 'dallas' }))
      .toBe('');
    expect(window.LocationContext.getOverlayView('dallas'))
      .toMatchObject({
        cta: {
          href: 'https://ecom.roller.app/TimeMissiondallas/onlinecheckout/en-US/products',
          bookingUrl: '',
          trigger: false,
        },
        bookLabelKey: 'nav.bookNow',
      });
    expect(window.LocationContext.getLocationView('dallas'))
      .toMatchObject({
        bookUrl: '#',
        bookLabel: 'Book Now',
        comingSoon: false,
      });
    expect(window.LocationContext.getLocationView('nashville'))
      .toMatchObject({
        bookUrl: '/contact#location=nashville&type=updates',
        bookLabel: 'Contact Us',
        comingSoon: true,
      });
    expect(window.TMBooking.getDestination({
      kind: 'tickets',
      locationId: 'manassas',
      preferLocationPageFlow: true,
    })).toBe('/manassas?book=1');
  });

  it('booking destinations preserve marketing params on external links and keep Briq local', async () => {
    const { context, window } = createBrowserContext({
      TM_DATA: {
        locations: [
          {
            id: 'lincoln',
            slug: 'lincoln',
            status: 'open',
            bookingUrl: 'https://bookings.clubspeed.com/R1/R1LINCOLN?filters=959',
            giftCardUrl: '',
            groupFormUrls: {},
          },
          {
            id: 'west-nyack',
            slug: 'west-nyack',
            status: 'open',
            bookingProvider: 'briq',
            bookingUrl: 'https://timemission-palisades.briqbookings.com',
            briqWidget: { domain: 'timemission-palisades' },
            giftCardUrl: '',
            groupFormUrls: {},
          },
        ],
      },
    });
    window.location.search = '?utm_source=paid&utm_campaign=spring&gclid=abc123&book=1';

    runScript('js/booking-journey.js', context);
    runScript('js/location-catalog-view.js', context);
    runScript('js/locations.js', context);
    runScript('js/booking-frame.js', context);
    runScript('js/booking-provider-briq.js', context);
    runScript('js/booking-navigation-adapters.js', context);
    runScript('js/booking-controller.js', context);
    await Promise.resolve();
    await Promise.resolve();

    expect(window.TMBooking.getDestination({ kind: 'tickets', locationId: 'lincoln' }))
      .toBe('https://bookings.clubspeed.com/R1/R1LINCOLN?filters=959&utm_source=paid&utm_campaign=spring&gclid=abc123');
    expect(window.TMBooking.resolveIntent({ kind: 'tickets', locationId: 'lincoln' }))
      .toMatchObject({
        presentation: 'link',
        usesBookingFrame: false,
      });
    expect(window.TMBooking.getDestination({ kind: 'tickets', locationId: 'west-nyack' }))
      .toBe('#briq-widget-container');
  });

  it('forces a venue-page reload if multiple Briq widget domains are configured', async () => {
    const { context, window } = createBrowserContext({
      TM_DATA: {
        locations: [
          {
            id: 'west-nyack',
            slug: 'west-nyack',
            status: 'open',
            bookingProvider: 'briq',
            bookingUrl: 'https://timemission-palisades.briqbookings.com',
            briqWidget: { domain: 'timemission-palisades' },
            groupFormUrls: {},
          },
          {
            id: 'future-briq',
            slug: 'future-briq',
            status: 'open',
            bookingProvider: 'briq',
            bookingUrl: 'https://future-briq.briqbookings.com',
            briqWidget: { domain: 'future-briq' },
            groupFormUrls: {},
          },
        ],
      },
    });

    runScript('js/booking-journey.js', context);
    runScript('js/location-catalog-view.js', context);
    runScript('js/locations.js', context);
    runScript('js/booking-frame.js', context);
    runScript('js/booking-provider-briq.js', context);
    runScript('js/booking-navigation-adapters.js', context);
    runScript('js/booking-controller.js', context);
    await Promise.resolve();
    await Promise.resolve();

    window.TMBooking.navigate({
      source: 'test_briq_guard',
      href: '#briq-widget-container',
      kind: 'tickets',
      locationId: 'future-briq',
    });

    expect(window.location.href).toBe('/future-briq?book=1');
  });

  it('runtime group, gift-card, and waiver routing follows location data', async () => {
    const byId = new Map(locationRecords.map((loc) => [loc.id, loc]));
    const { context, window } = createBrowserContext({
      TM_DATA: locationDoc,
    });

    runScript('js/booking-journey.js', context);
    runScript('js/location-catalog-view.js', context);
    runScript('js/locations.js', context);
    runScript('js/booking-frame.js', context);
    runScript('js/booking-provider-briq.js', context);
    runScript('js/booking-navigation-adapters.js', context);
    runScript('js/booking-controller.js', context);
    await Promise.resolve();
    await Promise.resolve();

    for (const [locationId, loc] of byId) {
      const slug = loc.slug || loc.id;
      const externalLocation = loc.externalUrl && !loc.pagePath;
      const expectedRuntimeHref = externalLocation
        ? loc.externalUrl
        : loc.status === 'temporarily-closed'
        ? `/contact#location=${slug}&type=closure`
        : loc.groupCheckoutUrl
        ? loc.groupCheckoutUrl
        : loc.bookingProvider === 'briq'
        ? '#briq-widget-container'
        : loc.externalUrl || loc.rollerCheckoutUrl || loc.bookingUrl || (loc.status === 'coming-soon' ? loc.signupUrl || `/contact#location=${slug}&type=updates` : '');
      const expectedPresentation = expectedRuntimeHref === '#briq-widget-container'
        ? 'briq-widget'
        : loc.externalUrl && expectedRuntimeHref === loc.externalUrl
        ? 'external-site'
        : loc.rollerCheckoutUrl && (expectedRuntimeHref === loc.rollerCheckoutUrl || expectedRuntimeHref === loc.groupCheckoutUrl)
        ? 'roller'
        : (expectedRuntimeHref ? 'link' : 'panel');
      expect(window.TMBooking.getDestination({
        kind: 'group-tickets',
        locationId,
      })).toBe(expectedRuntimeHref);
      expect(window.TMBooking.resolveIntent({
        kind: 'group-tickets',
        locationId,
      })).toMatchObject({
        href: expectedRuntimeHref,
        presentation: expectedPresentation,
      });
    }

    for (const [locationId, loc] of byId) {
      const groupUrls = loc.groupFormUrls || {};
      for (const groupType of groupTypes) {
        // A type without its own form falls back to the venue's default form (external-form venues).
        const configuredGroupUrl = groupUrls[groupType] || groupUrls.default || loc.groupsUrl || '';
        const isWestNyackBriq = locationId === 'west-nyack' && !!configuredGroupUrl;
        const externalLocation = loc.externalUrl && !loc.pagePath;
        const expectedRuntimeHref = externalLocation
          ? loc.externalUrl
          : loc.status === 'temporarily-closed'
          ? `/contact#location=${loc.slug || loc.id}&type=closure`
          : isWestNyackBriq
          ? '#briq-widget-container'
          : configuredGroupUrl;
        const expectedPresentation = externalLocation
          ? 'external-site'
          : isWestNyackBriq
          ? 'briq-widget'
          : loc.groupFormPresentation === 'iframe' && expectedRuntimeHref && loc.status !== 'temporarily-closed'
          ? 'iframe'
          : (expectedRuntimeHref ? 'link' : 'panel');
        expect(window.TMBooking.getDestination({
          kind: 'groups',
          groupType,
          locationId,
        })).toBe(expectedRuntimeHref);
        expect(window.TMBooking.resolveIntent({
          kind: 'groups',
          groupType,
          locationId,
        })).toMatchObject({
          href: expectedRuntimeHref,
          presentation: expectedPresentation,
          usesBookingFrame: expectedPresentation === 'iframe',
        });
        if (isWestNyackBriq) {
          expect(window.TMBooking.resolveIntent({
            kind: 'groups',
            groupType,
            locationId,
          })).toMatchObject({
            href: '#briq-widget-container',
            presentation: 'briq-widget',
            usesBriqWidget: true,
          });
        }
      }
    }

    for (const [locationId, loc] of byId) {
      const expected = loc.externalUrl && !loc.pagePath
        ? loc.externalUrl
        : loc.status === 'temporarily-closed'
        ? `/contact#location=${loc.slug || loc.id}&type=closure`
        : loc.giftCardUrl || '';
      expect(window.TMBooking.getDestination({ kind: 'gift-cards', locationId })).toBe(expected);
    }

    for (const [locationId, loc] of byId) {
      const expected = loc.externalUrl && !loc.pagePath
        ? loc.externalUrl
        : loc.status === 'temporarily-closed'
        ? `/contact#location=${loc.slug || loc.id}&type=closure`
        : loc.waiverUrl || '';
      expect(window.TMBooking.getDestination({ kind: 'waiver', locationId })).toBe(expected);
    }
  });

  it('embeds the Brussels group inquiry form without changing other Roller form handoffs', () => {
    const brussels = locationRecords.find((location) => location.id === 'brussels');
    const { context, window } = createBrowserContext();
    runScript('js/booking-journey.js', context);

    const intent = window.TMBookingJourney.resolveIntent({
      kind: 'groups',
      groupType: 'corporate',
      locationId: 'brussels',
      location: {
        ...brussels,
        externalUrl: '',
        pagePath: '/brussels',
      },
      resolveHref: true,
    });

    expect(intent).toMatchObject({
      href: 'https://forms.roller.app/#/terminal1/4fc51060f1c8424/form',
      presentation: 'iframe',
      usesBookingFrame: true,
    });

    expect(window.TMBookingJourney.resolveIntent({
      href: 'https://forms.example/unconfigured',
      kind: 'groups',
      location: {
        ...brussels,
        externalUrl: '',
        pagePath: '/brussels',
      },
      resolveHref: false,
    })).toMatchObject({
      presentation: 'link',
      usesBookingFrame: false,
    });
  });

  it('booking click handler prompts for tickets without a selected location but still navigates non-ticket links', async () => {
    const { context, window } = createBrowserContext();
    runScript('js/booking-journey.js', context);
    runScript('js/booking-frame.js', context);
    runScript('js/booking-provider-briq.js', context);
    runScript('js/booking-navigation-adapters.js', context);
    runScript('js/booking-controller.js', context);

    function makeButton(attrs) {
      let clickHandler = null;
      const values = { ...attrs };
      return {
        className: 'btn-ticket-book',
        getAttribute(name) { return values[name] ?? null; },
        setAttribute(name, value) { values[name] = String(value); },
        removeAttribute(name) { delete values[name]; },
        addEventListener(type, handler) {
          if (type === 'click') clickHandler = handler;
        },
        removeEventListener() {},
        click() {
          clickHandler({
            currentTarget: this,
            preventDefault() {},
          });
        },
      };
    }

    const ticketCta = makeButton({
      href: '#',
      'data-tm-booking-url': 'https://checkout.example/manassas',
      'data-tm-booking-kind': 'tickets',
    });
    let opened = 0;
    window.TMBooking.attach(
      { querySelectorAll: () => [ticketCta] },
      { openPanel: () => { opened += 1; } },
    );
    ticketCta.click();
    expect(window.location.href).toBe('');
    expect(opened).toBe(1);

    const waiverCta = makeButton({
      href: '/waiver',
      'data-tm-booking-kind': 'waiver',
    });
    window.TMBooking.attach(
      { querySelectorAll: () => [waiverCta] },
      { openPanel: () => { opened += 1; } },
    );
    waiverCta.click();
    expect(window.location.href).toBe('/waiver');
    expect(opened).toBe(1);
  });

  it('waits for location data instead of asking for a location when a venue ticket button is clicked early', async () => {
    const { context, window } = createBrowserContext();
    let releaseLocations;
    window.TM = {
      locations: [],
      current: null,
      ready: new Promise((resolve) => { releaseLocations = resolve; }),
      get(id) { return this.locations.find((loc) => loc.id === id) || null; },
    };
    runScript('js/booking-journey.js', context);
    runScript('js/booking-navigation-adapters.js', context);
    runScript('js/booking-controller.js', context);

    function makeButton(attrs) {
      let clickHandler = null;
      const values = { ...attrs };
      return {
        className: 'btn-location-book',
        getAttribute(name) { return values[name] ?? null; },
        setAttribute(name, value) { values[name] = String(value); },
        removeAttribute(name) { delete values[name]; },
        addEventListener(type, handler) { if (type === 'click') clickHandler = handler; },
        removeEventListener() {},
        click() { clickHandler({ currentTarget: this, preventDefault() {} }); },
      };
    }

    const heroCta = makeButton({
      href: '#',
      'data-tm-booking-trigger': '',
      'data-tm-booking-url': 'https://checkout.example/dallas',
      'data-tm-booking-kind': 'tickets',
      'data-tm-location': 'dallas',
    });
    let opened = 0;
    window.TMBooking.attach(
      { querySelectorAll: () => [heroCta] },
      { openPanel: () => { opened += 1; } },
    );

    heroCta.click();
    heroCta.click();
    expect(opened).toBe(0);
    expect(window.openCalls).toEqual([]);

    window.TM.locations = [{ id: 'dallas', slug: 'dallas', status: 'open', bookingUrl: 'https://checkout.example/dallas' }];
    releaseLocations();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(opened).toBe(0);
    expect(window.openCalls.map((call) => call.url)).toEqual(['https://checkout.example/dallas']);
  });
});
