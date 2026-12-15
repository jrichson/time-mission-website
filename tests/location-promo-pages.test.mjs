import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { normalizeRouteRegistry, routeRegistry } from '../src/lib/route-registry.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

describe('location campaign pages', () => {
  it('gives each open location an unlisted, noindex staff sign-up page for QR codes', () => {
    const routes = routeRegistry;
    const robots = JSON.parse(read('src/data/site/seo-robots.json'));
    const locations = JSON.parse(read('data/locations.json')).locations;
    const staffForms = {
      philadelphia: 'TdKs4g',
      houston: 'XZcy3N',
      manassas: 'SKKE6Y',
      'mount-prospect': 'RrFyyG',
      'orland-park': 'VzwmTf',
      dallas: 'VA7BVB',
      nashville: 'VyQRqf',
    };
    for (const [slug, formId] of Object.entries(staffForms)) {
      const canonicalPath = `/${slug}/signup`;
      expect(read(`src/pages/${slug}/signup.astro`)).toContain(`formId="${formId}" locationSlug="${slug}"`);
      expect(routes.routes).toContainEqual(expect.objectContaining({
        canonicalPath,
        outputFile: `${slug}/signup.html`,
        sitemap: false,
      }));
      expect(robots.rules).toContainEqual({ match: 'exact', path: canonicalPath, robots: 'noindex,follow' });
      expect(read('_headers.tmpl')).toContain(`${canonicalPath}\n  X-Robots-Tag: noindex`);
      expect(read('_redirects')).toContain(`${canonicalPath}.html ${canonicalPath} 301`);
      const location = locations.find((loc) => loc.slug === slug);
      expect(location.signupUrl).toBeUndefined();
    }
  });

  it('retires the Dallas free-ticket page while keeping paid booking now that Dallas is open', () => {
    const routes = routeRegistry;
    const dallas = JSON.parse(read('data/locations.json')).locations.find((location) => location.slug === 'dallas');
    // /dallas/signup is now the unlisted staff QR page, not the free-ticket form.
    expect(read('src/pages/dallas/signup.astro')).not.toContain('QYqsMS');
    expect(dallas.signupUrl).toBeUndefined();
    expect(dallas.bookingUrl).toBe('https://book.dallas.timemission.com/TimeMissiondallas/onlinecheckout/en-US/products');
    expect(dallas.rollerCheckoutUrl).toBe('https://book.dallas.timemission.com/TimeMissiondallas/onlinecheckout/en-US/products');
    expect(dallas.bookingProvider).toBe('roller');
    expect(dallas.status).toBe('open');
    expect(dallas.openingLabel).toBeUndefined();
    expect(routes.aliases.some((alias) => alias.source.startsWith('/dallas/signup'))).toBe(false);
    expect(read('_redirects')).not.toContain('/dallas/signup /dallas 301');
    expect(read('cms/migrations/20261104_090000_retire_dallas_signup.ts')).toContain('SET "published" = false');
  });

  it('books Nashville on Roller now that tickets are on sale', () => {
    const nashville = JSON.parse(read('data/locations.json')).locations.find((location) => location.slug === 'nashville');
    const checkout = 'https://book.nashville.timemission.com/timemissionnashville/onlinecheckout/en-us/home';
    // /nashville/signup is now the unlisted staff QR page, not the free-ticket form.
    expect(read('src/pages/nashville/signup.astro')).not.toContain('XHnsxT');
    expect(nashville.signupUrl).toBeUndefined();
    expect(nashville.bookingUrl).toBe(checkout);
    expect(nashville.rollerCheckoutUrl).toBe(checkout);
    expect(nashville.bookingProvider).toBe('roller');
    expect(read('cms/migrations/index.ts')).toContain("name: '20261215_090000_nashville_booking'");
  });

  it('retires every School Night page to its location homepage', () => {
    const routes = routeRegistry;
    const redirects = read('_redirects');
    const retirement = read('cms/migrations/20260930_100000_school_night_retirement.ts');
    const snapshot = read('cms/migration-data/20260930_educators_december_extension_snapshot.ts');

    for (const locationSlug of ['houston', 'manassas', 'mount-prospect', 'orland-park']) {
      expect(fs.existsSync(path.join(root, `src/pages/${locationSlug}/school-night.astro`))).toBe(false);
      expect(routes.routes.some((route) => route.canonicalPath === `/${locationSlug}/school-night`)).toBe(false);
      for (const source of [
        `/${locationSlug}/school-night`,
        `/${locationSlug}/school-night.html`,
        `/${locationSlug}/promos/school-night`,
        `/${locationSlug}/promos/school-night.html`,
      ]) {
        expect(routes.aliases).toContainEqual({ source, target: `/${locationSlug}`, status: 301 });
        expect(redirects).toContain(`${source} /${locationSlug} 301\n`);
      }
      expect(snapshot).toContain(`'/${locationSlug}/school-night'`);
    }
    expect(retirement).toContain('SET "published" = false');
    expect(retirement).toContain('WHERE "link_url" = ${path}');
  });

  it('publishes the educator copy, supplied image, and Klaviyo embed', () => {
    const page = read('src/pages/houston/educators.astro');
    const shell = read('src/components/EducatorPage.astro');
    const template = read('src/components/EducatorOffer.astro');

    expect(page).toContain('formId="YsG3eB"');
    expect(page).toContain('locationName="Houston"');
    expect(page).toContain('locationSlug="houston"');
    // Klaviyo's script is loaded by js/klaviyo-fallback.js for the account on the embed.
    expect(shell).not.toContain('static.klaviyo.com/onsite/js/klaviyo.js');
    expect(read('src/components/KlaviyoEmbedForm.astro')).toContain('data-tm-klaviyo-company={klaviyoCompany}');
    expect(read('src/components/KlaviyoEmbedForm.astro')).toContain("'https://static.klaviyo.com/onsite/js/klaviyo.js?company_id=' + klaviyoCompany");
    expect(shell).toContain('canonicalPath: `/${locationSlug}/educators`');
    expect(shell).toContain('bodyDataLocation={locationSlug}');
    expect(template).toContain('<span>Educators Free</span>');
    expect(template).toContain('<span>Now Through Dec 31</span>');
    expect(template).toContain('now extended through December 31');
    expect(template).toContain('Limit one free educator ticket per purchase.');
    expect(template).toContain('valid through December 31, 2026');
    expect(template).not.toContain('September 30');
    expect(template).not.toContain('School Night');
    expect(template).toContain('Every educator gets a free mission');
    expect(template).toContain('<KlaviyoEmbedForm formId={formId} formName="educator_appreciation" />');
    const embed = read('src/components/KlaviyoEmbedForm.astro');
    expect(embed).toContain('class={`klaviyo-form-${formId}`}');
    expect(embed).toContain('data-tm-form-name={formName}');
    expect(embed).toContain('data-tm-klaviyo-form-id={formId}');
    expect(template).toContain('aria-label="Educator signup form"');
    expect(template).not.toContain('Get your promo code</h2>');
    expect(template).toContain('/assets/photos/promos/houston-educators-control-room-1200.webp');
    expect(template).not.toContain('imagePending');
    expect(template).toContain('Available to K-12 teachers, administrators, and school staff with a valid school ID.');
    expect(template).toContain('Two ticket minimum applies to all bookings');
  });

  it('publishes the matching Philadelphia educator offer with its supplied Klaviyo form', () => {
    const page = read('src/pages/philadelphia/educators.astro');
    const template = read('src/components/EducatorOffer.astro');

    expect(page).toContain('formId="YAhjX2"');
    expect(page).toContain('locationName="Philadelphia"');
    expect(page).toContain('locationSlug="philadelphia"');
    expect(template).toContain('backLink={{ href: `/${locationSlug}`, label: locationName }}');
    expect(template).toContain('Every educator gets a free mission at Time Mission {locationName}');
    expect(template).toContain('Valid at Time Mission {locationName} only.');
  });

  it.each([
    { formId: 'WC5BHF', locationName: 'Nashville', locationSlug: 'nashville' },
    { formId: 'TzbcnW', locationName: 'Dallas', locationSlug: 'dallas' },
    {
      formId: 'TwcrHA',
      locationName: 'Manassas',
      locationSlug: 'manassas',
    },
    {
      formId: 'XmbdNb',
      locationName: 'Mount Prospect',
      locationSlug: 'mount-prospect',
    },
    {
      formId: 'SmY6Us',
      locationName: 'Orland Park',
      locationSlug: 'orland-park',
    },
  ])('publishes the $locationName educator offer with its supplied Klaviyo form', ({
    formId,
    locationName,
    locationSlug,
  }) => {
    const page = read(`src/pages/${locationSlug}/educators.astro`);

    expect(page).toContain(`formId="${formId}"`);
    expect(page).toContain(`locationName="${locationName}"`);
    expect(page).toContain(`locationSlug="${locationSlug}"`);
  });

  it('publishes the Brussels weekday offer and exact SCHOOL20 checkout', () => {
    const page = read('src/pages/brussels/back-to-school-sale.astro');
    const shell = read('src/components/LocationPromotionPage.astro');

    expect(page).toContain('Get 20% OFF missions at Time Mission Brussels on weekdays, Wednesday through Friday.');
    expect(page).toContain('bookingPresentation="direct"');
    expect(page).toContain('promoCode="SCHOOL20"');
    expect(page).toContain('https://ecom.roller.app/TERMINAL1/timemission/nl-BE/products?code=SCHOOL20');
    expect(page).toContain('runThrough="Runs through September 20."');
    expect(shell).toContain("bookingPresentation?: 'direct' | 'roller'");
    expect(shell).toContain("bookingPresentation === 'roller'");
  });

  it('publishes the Nashville grand opening offer with the exact OPEN50 checkout', () => {
    const page = read('src/pages/nashville/grand-opening.astro');
    expect(page).toContain('<OpeningOfferPage');
    expect(page).toContain('promoCode="OPEN50"');
    expect(page).toContain('https://ecom.roller.app/TimeMissionNashville/onlinecheckout/en-US/products?code=OPEN50');
    expect(page).toContain('hasImage');
  });

  it('wires every opening offer page into routes, SEO, Spanish copy, images and its ticker', async () => {
    const { openingOfferCopy, openingOfferSpanish, openingOfferTicker, openingOfferImagePath, openingOfferImageWidths } =
      await import('../src/lib/opening-offer-copy.mjs');
    const routes = routeRegistry.routes;
    const seo = JSON.parse(read('src/data/site/seo-routes.json'));
    const outputs = JSON.parse(read('src/data/site/astro-rendered-output-files.json')).outputFiles;
    const pageI18n = JSON.parse(read('src/data/site/page-i18n.json'));
    const es = pageI18n._profiles.us.translations.es;
    const i18n = JSON.parse(read('src/data/site/i18n.json')).translations;
    const locationsDoc = JSON.parse(read('data/locations.json'));
    const locations = Array.isArray(locationsDoc) ? locationsDoc : locationsDoc.locations;
    const redirects = read('_redirects');
    const layout = read('src/layouts/SiteLayout.astro');
    const slugs = fs.readdirSync(path.join(root, 'src/pages'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(root, 'src/pages', entry.name, 'grand-opening.astro')))
      .map((entry) => entry.name);
    expect(slugs).toContain('nashville');

    for (const slug of slugs) {
      const page = read(`src/pages/${slug}/grand-opening.astro`);
      const code = page.match(/promoCode="([^"]+)"/)?.[1];
      const percent = Number(page.match(/percentOff=\{(\d+)\}/)?.[1] || 50);
      const location = locations.find((loc) => loc.slug === slug);
      const copy = openingOfferCopy({ city: location.shortName, percent, code });
      const path_ = `/${slug}/grand-opening`;

      expect(routes.find((route) => route.canonicalPath === path_), slug).toMatchObject({ sitemap: true });
      expect(outputs, slug).toContain(`${slug}/grand-opening.html`);
      expect(redirects, slug).toContain(`${path_}.html ${path_} 301`);
      expect(seo[path_], slug).toMatchObject({ title: copy.seoTitle, description: copy.seoDescription });
      for (const english of Object.keys(openingOfferSpanish({ city: location.shortName, percent, code }))) {
        expect(es[english], `${slug}: ${english}`).toBeTruthy();
      }
      expect(pageI18n._policy.preservedSourceTerms.common, slug).toContain(code);
      if (page.includes('hasImage')) {
        for (const width of openingOfferImageWidths) {
          expect(fs.existsSync(path.join(root, openingOfferImagePath(slug, width).slice(1))), `${slug} ${width}`).toBe(true);
        }
      }
      const tickers = openingOfferTicker({ percent });
      if (location.ticker === tickers.en) {
        for (const lang of ['en', 'es']) expect(i18n[lang][`ticker.location.${slug}`], `${slug} ${lang}`).toBe(tickers[lang]);
        expect(layout, slug).toMatch(new RegExp(`usTickerLocationSlugs = new Set\\(\\[[^\\]]*'${slug}'`));
      }
    }
  });

  it('plans a new opening offer for a location without one', async () => {
    const { planOpeningOffer } = await import('../scripts/new-opening-offer.mjs');
    const locationsDoc = JSON.parse(read('data/locations.json'));
    const locations = Array.isArray(locationsDoc) ? locationsDoc : locationsDoc.locations;
    const target = locations.find((loc) => loc.region === 'us' && loc.ticker
      && !fs.existsSync(path.join(root, `src/pages/${loc.slug}/grand-opening.astro`)));
    const plan = planOpeningOffer(root, {
      slug: target.slug,
      code: 'TEST25',
      bookingUrl: 'https://ecom.roller.app/Example/onlinecheckout/en-US/products?code=TEST25',
      percent: 25,
      ticker: true,
      image: '',
    }, { previousTicker: target.ticker, today: '2026-01-01' });

    const page = plan.files.get(`src/pages/${target.slug}/grand-opening.astro`);
    expect(page).toContain('promoCode="TEST25"');
    expect(page).toContain('percentOff={25}');
    expect(page).not.toContain('hasImage');
    expect(JSON.parse(plan.files.get('src/data/site/seo-routes.json'))[`/${target.slug}/grand-opening`].title)
      .toMatch(/^25% Off Tickets: Grand Opening \| Time Mission /);
    // The new route is stored minimal; the route loader fills id, outputFile, redirectSources, sitemap and status.
    const plannedRoutes = JSON.parse(plan.files.get('src/data/routes.json')).routes;
    expect(plannedRoutes).toContainEqual({ canonicalPath: `/${target.slug}/grand-opening` });
    expect(normalizeRouteRegistry({ routes: plannedRoutes }).routes).toContainEqual(expect.objectContaining({
      id: `${target.slug}-grand-opening`,
      outputFile: `${target.slug}/grand-opening.html`,
    }));
    expect(plan.files.get('data/locations.json')).toContain('"ticker": "OPENING OFFER: 25% OFF TICKETS"');
    expect(plan.files.get('src/layouts/SiteLayout.astro')).toContain(`'${target.slug}'`);
    const snapshot = [...plan.files.keys()].find((rel) => rel.endsWith('_opening_offer_snapshot.ts'));
    expect(plan.files.get(snapshot)).toContain(`previousTicker: '${target.ticker}'`);
    expect(plan.files.get('cms/migrations/index.ts')).toContain(`name: '${plan.migration}'`);
    // The migration sorts after every existing one, even with an old date.
    const last = fs.readdirSync(path.join(root, 'cms/migrations')).filter((n) => /^\d{8}_/.test(n)).sort().at(-1);
    expect(plan.migration > last.replace(/\.ts$/, '')).toBe(true);
    expect(() => planOpeningOffer(root, { slug: 'nashville', code: 'X1', bookingUrl: 'https://x.test', percent: 50, ticker: false, image: '' }))
      .toThrow(/already exists/);
  });

  it('schedules the linked location tickers and restores the standing messages after each sale', () => {
    const brusselsSnapshot = read('cms/migration-data/20260902_brussels_back_to_school_sale_snapshot.ts');
    const usSnapshot = read('cms/migration-data/20260908_school_night_promotions_snapshot.ts');

    for (const locationSlug of ['manassas', 'mount-prospect', 'orland-park']) {
      expect(usSnapshot).toContain(`linkUrl: '/${locationSlug}/school-night'`);
    }
    expect(usSnapshot).toContain("message: '$10 OFF TICKETS – BACK TO SCHOOL'");
    expect(usSnapshot).toContain("locationSlug: 'houston'");
    expect(usSnapshot).toContain("startsAt: '2026-09-07T00:00:00-04:00'");
    expect(brusselsSnapshot).toContain("linkUrl: '/brussels/back-to-school-sale'");
    expect(brusselsSnapshot).toContain("startsAt: '2026-09-02T00:00:00+02:00'");
    expect(brusselsSnapshot).toContain("endsAt: '2026-09-21T00:00:00+02:00'");
  });

  it('keeps the reference layout responsive without exposing implementation placeholders', () => {
    const component = read('src/components/PromoSplit.astro');
    const css = read('css/page-promo.css');

    expect(component).not.toContain('Campaign image placeholder');
    expect(component).not.toContain('imagePending');
    expect(css).not.toContain('.tm-promo-landing__image-status');
    expect(css).not.toContain('.tm-promo-form__heading');
    expect(css).not.toContain('background: rgba(13, 13, 13, 0.62)');
    expect(css).toContain('grid-template-columns: minmax(0, 1fr) minmax(0, 1fr)');
    expect(css).toContain('color: var(--white);');
    expect(css).toContain('.tm-promo-landing__title--educators span');
    expect(css).toContain('white-space: nowrap;');
    expect(css).toContain('.tm-promo-landing__media {\n        order: 1;');
    expect(css).toContain('.tm-promo-landing__content {\n        order: 2;');
  });
});
