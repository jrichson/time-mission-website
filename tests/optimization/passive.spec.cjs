const { test, expect } = require('@playwright/test');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
// Keep the browser fixture in its launch window. The receiver has an independent clock.
const read = file => readFileSync(path.join(root, file), 'utf8')
    .replace('Date.UTC(2027, 0, 14, 1, 39, 4)', 'Date.now() + 86400000')
    .replace('Date.UTC(2027, 0, 13, 5, 13, 37)', 'Date.now() + 3600000');
const site = 'https://www.timemission.com';
const venues = JSON.parse(read('data/locations.json')).locations
    .filter(l => l.region === 'us' && l.bookingProvider === 'roller' && l.status === 'open');
const location = venues.find(l => l.slug === 'philadelphia');
const home = location.rollerCheckoutUrl;
const ref = 'MyIRAFVEd0aImaq7zN3u_w';
const digest = createHash('sha256').update(ref).digest('hex');
const { hook, draftListener } = require('../../scripts/optimization/booking-journey-gtm.cjs');

// An optional local copy of tag 279 exercises the real forwarding boundary. Never fetch or ship the tag.
function listener() {
    if (!process.env.TM_LISTENER_HTML) return `addEventListener('message', messageEvent => {
        const { source, type, payload } = messageEvent.data;
        if (source === 'roller' && type === 'roller_event') { ${hook} }
    });`;
    const html = readFileSync(process.env.TM_LISTENER_HTML, 'utf8');
    return draftListener(html).trim().slice(8, -9);
}

test.beforeEach(async ({ context }) => {
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (route.request().method() !== 'GET') throw new Error('Unexpected write');
        if (venues.some(v => v.rollerCheckoutUrl === url.href)) return route.fulfill({ contentType: 'text/html', body: 'Checkout fixture' });
        if (url.origin !== site) return route.abort(); // Exercise the site's real fallback frame.
        if (['/js/booking-pilot-scope.js', '/js/philadelphia-observer.js', '/js/philadelphia-passive.js'].includes(url.pathname))
            return route.fulfill({ contentType: 'text/javascript', body: read(url.pathname.slice(1)) });
        const current = venues.find(v => url.pathname.split('/').includes(v.slug)) || location;
        const trigger = 'data-tm-booking-trigger data-tm-booking-kind="tickets"';
        const local = `${trigger} data-tm-location="${current.slug}" data-tm-booking-url="${current.rollerCheckoutUrl}"`;
        return route.fulfill({ contentType: 'text/html', body: `<body data-location="${current.slug}">
            <div class="nav-right"><a class="btn-tickets" href="#" ${trigger}>Navigation</a></div>
            <div class="mobile-book-bar"><a class="btn-tickets mobile-book-btn" href="#" ${trigger}>Book Now</a></div>
            <div class="mobile-menu-cta"><a class="btn-tickets" href="#" ${trigger}>Menu</a></div>
            <div class="hero-cta"><a class="btn-primary btn-location-book" href="#" ${local}>Hero</a></div>
            <a class="portal-cta btn-book-now" href="#" ${trigger}>Content</a>
            <section class="final-cta"><a class="btn-primary btn-location-book" href="#" ${local}>Final</a></section>
        </body>` });
    });
});

async function setup(page, options = {}) {
    await page.goto(site + (options.path || '/philadelphia'));
    await page.evaluate(opts => {
        window.__TM_TAGGING_CONFIG__ = { consent_profile: opts.profile || 'us_open' };
        window.__TM_CONSENT_STATE__ = { analytics_storage: opts.consent || 'granted' };
        if (opts.gpc) Object.defineProperty(navigator, 'globalPrivacyControl', { value: true });
    }, options);
    await page.evaluate(loc => {
        window.TM = { current: loc, get: () => loc, locations: [loc] };
        window.dataLayer = [];
    }, options.venue || location);
    for (const name of ['a11y','consent-bridge','analytics','booking-journey','booking-frame',
        'booking-navigation-adapters','booking-controller']) {
        await page.addScriptTag({ content: read('js/' + name + '.js') });
    }
    await page.evaluate(() => window.TMBooking.attach(document, { pageLocationSlug: window.TM.current.slug }));
    await page.addScriptTag({ content: listener() });
}

async function send(page, event, id, transaction_id, destination = home) {
    const frame = page.frames().find(f => f.url() === destination);
    await frame.evaluate(payload => parent.postMessage(payload, 'https://www.timemission.com'), {
        type: 'roller_event', source: 'roller', message_id: id,
        payload: { event, eventModel: { transaction_id, guest: 'discard_this' } },
    });
}

test('GTM handoff reaches the isolated receiver once and withdrawal erases it', async ({ page, context }) => {
    const { pilotDb, endpoint } = require('./pilot-db.cjs');
    const { db, mf } = await pilotDb();
    const statuses = [];
    try {
        await db.prepare('UPDATE phl_run SET stopped=0').run();
        await context.route(endpoint, async route => {
            const req = route.request();
            const headers = await req.allHeaders();
            expect(headers.cookie || headers.referer || headers.authorization).toBeUndefined();
            expect(req.postData() || '').not.toMatch(/https|MyIRAFV|discard_this/);
            // Playwright intercepts before Chromium adds Fetch Metadata. Verify the wire header separately.
            headers['sec-fetch-site'] ??= 'same-origin';
            const response = await mf.dispatchFetch(endpoint, {
                method: req.method(), headers, body: req.postData(),
            });
            statuses.push(response.status);
            await route.fulfill({ status: response.status, body: await response.text() });
        });
        const enter = async (page, path) => {
            await setup(page, { path });
            await page.waitForFunction(() => !!window.__tmBookingJourney);
            expect(await page.evaluate(() => Object.keys(window.__tmBookingJourney || {}))).toEqual(['observe']);
        };
        await page.setViewportSize({ width: 1280, height: 800 });
        await enter(page, '/es/philadelphia/missions?ignore=discard_this');
        const grant = await page.evaluate(() => JSON.parse(localStorage.getItem('tm.phl.passive.dec26')));
        // Wait for the actual async GTM observer rather than guessing when hashing has finished.
        await page.evaluate(() => {
            const bridge = window.__tmBookingJourney;
            window.done = [];
            window.__tmBookingJourney = { async observe(...args) {
                await bridge.observe(...args);
                window.done.push(args[1]);
            } };
        });
        await page.getByText('Content').click();
        await page.frameLocator('iframe').getByText('Checkout fixture').waitFor();
        await send(page, 'view_item_list', 'start');
        await page.waitForFunction(() => window.done.length === 1);
        await send(page, 'purchase', 'one', ref);
        await send(page, 'purchase', 'two', ref);
        await page.waitForFunction(() => window.done.length === 3);
        // Visit, handoff, frame and receipt are durable even before pagehide.
        await expect.poll(() => statuses.slice()).toEqual([200, 204, 204, 204, 204]);
        const rows = await db.prepare('SELECT snapshot FROM phl_review WHERE disputed=0').all();
        expect(rows.results).toHaveLength(1);
        expect(JSON.parse(rows.results[0].snapshot)).toMatchObject({ v: 3, page: 'missions', locale: 'es',
            visitor: grant.visitor, button: 'content', digest, state: 'confirmed' });
        expect(rows.results[0].snapshot.includes(grant.proof)).toBe(false);
        // Reopening after payment must never turn a settled claim into a conflicting terminal state.
        await page.locator('.booking-frame-close').click();
        await page.getByText('Content').click();
        await page.frameLocator('iframe').getByText('Checkout fixture').waitFor({ timeout: 3000 });
        await send(page, 'purchase', 'replayed', ref);
        await page.waitForFunction(() => window.done.length === 4);
        await page.goto(site + '/next');
        const tab = await context.newPage();
        await enter(page);
        await enter(tab, '/philadelphia/contact');
        await expect.poll(() => db.prepare('SELECT COUNT(*) AS n FROM phl_review').first('n')).toBe(3);
        expect(await db.prepare('SELECT COUNT(*) n FROM phl_grant').first('n')).toBe(1);
        await page.evaluate(() => window.TMConsent.update({ analytics_storage: 'denied' }));
        await tab.waitForFunction(() => !window.__tmBookingJourney);
        await tab.goto(site + '/next');
        await expect.poll(() => db.prepare('SELECT COUNT(*) AS n FROM phl_grant').first('n')).toBe(0);
        await page.goto(site + '/next');
        expect(await db.prepare('SELECT count(*) AS n FROM phl_snapshot').first('n')).toBe(0);
        expect(statuses.every(code => code === 200 || code === 204)).toBe(true);
    } finally { await mf.dispose(); }
});


test('denial, Global Privacy Control and other profiles send no measurement', async ({ page, context }) => {
    let calls = 0;
    await context.route(site + '/api/booking-journey', route => {
        calls++;
        return route.abort();
    });
    for (const options of [{ profile: 'eu_strict' }, { gpc: true }, { consent: 'denied' }, {}]) {
        if (options.gpc || options.consent) await page.evaluate(() => localStorage.clear());
        await setup(page, options);
        await page.evaluate(async () => (await import('/js/philadelphia-passive.js?v=5')).startPilot());
        expect(await page.evaluate(() => !!window.__tmBookingJourney)).toBe(false);
    }
    expect(calls).toBe(0);
});

test('early click never blocks checkout or backfills a click', async ({ page, context }) => {
    const requests = [];
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await context.route(site + '/api/booking-journey', async route => {
        requests.push(route.request().method());
        await pending;
        await route.fulfill({ status: 200, json: {
            visitor: 'd0f589e5-ddbe-4fe9-81fa-a126c23d0100', proof: 'a'.repeat(64), expires: Math.floor(Date.now()/1000) + 300,
        } });
    });
    await setup(page);
    await expect.poll(() => requests.length).toBe(1);
    await page.getByText('Book Now').click();
    await page.frameLocator('iframe').getByText('Checkout fixture').waitFor();
    release();
    await page.evaluate(() => navigator.locks.request('tm.phl.passive.dec26', () => {}));
    expect(await page.evaluate(() => !!window.__tmBookingJourney)).toBe(false);
    expect(requests).toEqual(['POST']);
});

async function recordPilot(context) {
    const events = [];
    await context.route(site + '/api/booking-journey', async route => {
        const body = route.request().postDataJSON();
        if (body.profile) return route.fulfill({ status: 200, json: {
            visitor: 'd0f589e5-ddbe-4fe9-81fa-a126c23d0100', proof: 'a'.repeat(64), expires: Math.floor(Date.now()/1000)+300,
        } });
        if (body.state) events.push(body);
        return route.fulfill({ status: 204 });
    });
    return events;
}

// The live widget hides its iframe between opens. The site's fallback resets its src.
const widgetUrl = 'https://cdn.rollerdigital.com/scripts/widget/checkout_iframe.js';
async function reusableWidget(context) {
    await context.route(widgetUrl, route => route.fulfill({ contentType: 'text/javascript', body: `
        const target = document.currentScript.getAttribute('data-checkout');
        let checkout;
        window.RollerCheckout = { show() {
            if (!checkout) {
                checkout = document.createElement('iframe');
                checkout.src = target;
                const close = document.createElement('button');
                close.textContent = 'Hide widget';
                close.onclick = () => { checkout.hidden = true; };
                document.body.append(checkout, close);
            }
            checkout.hidden = false;
        } };
    ` }));
}

async function openBound(page, context) {
    const events = await recordPilot(context);
    await setup(page);
    await page.waitForFunction(() => !!window.__tmBookingJourney);
    await page.getByText('Navigation').click();
    await page.frameLocator('iframe').getByText('Checkout fixture').waitFor();
    await send(page, 'view_item_list', 'first');
    await expect.poll(() => events.at(-1)?.state).toBe('bound');
    return events;
}

for (const mode of ['blocked', 'missing API', 'reused widget']) {
    test('checkout retry with ' + mode + ' retains one page journey', async ({ page, context }) => {
        if (mode === 'reused widget') await reusableWidget(context);
        if (mode === 'missing API') await context.route(widgetUrl,
            route => route.fulfill({ contentType: 'text/javascript', body: '' }));
        const events = await openBound(page, context);
        const first = events.find(e => e.state === 'handoff');
        await page.getByRole('button', { name: mode === 'reused widget' ? 'Hide widget' : 'Close booking' }).click();
        await page.getByText('Book Now').click();
        await page.frameLocator('iframe').getByText('Checkout fixture').waitFor({ timeout: 3000 });
        await expect(page.locator('iframe')).toHaveCount(1);
        const starts = await page.evaluate(() => window.dataLayer.filter(e => e.event === 'CHECKOUT_START'));
        expect(starts.map(e => e.parameters.DESTINATION_URL)).toEqual([home, home]);
        expect(new Set(starts.map(e => e.event_id)).size).toBe(2);
        if (mode !== 'reused widget') await send(page, 'page_view', 'restart');
        await send(page, 'purchase', 'receipt', ref);
        await send(page, 'purchase', 'duplicate', ref);
        await expect.poll(() => events.at(-1)?.state).toBe('confirmed');
        expect(events.filter(e => e.state === 'confirmed')).toEqual([{ ...first,
            state: 'confirmed', confirmedAt: expect.any(Number), digest }]);
        expect(events.some(e => e.state === 'ambiguous')).toBe(false);
    });
}

test('a reset fallback cannot claim a purchase without a fresh binding', async ({ page, context }) => {
    const events = await openBound(page, context);
    await page.locator('.booking-frame-close').click();
    await page.getByText('Navigation').click();
    await page.frameLocator('iframe').getByText('Checkout fixture').waitFor();
    await send(page, 'purchase', 'unbound', ref);
    await expect.poll(() => events.at(-1)?.state).toBe('unresolved');
    expect(events.some(e => e.digest)).toBe(false);
});

test('a replayed checkout start cannot validate a retry', async ({ page, context }) => {
    await reusableWidget(context);
    const events = await openBound(page, context);
    await page.getByText('Hide widget').click();
    await page.evaluate(() => document.addEventListener('click', () => {
        const rows = window.dataLayer.filter(e => e.event === 'CHECKOUT_START');
        rows[1].event_id = rows[0].event_id;
    }, { once: true }));
    await page.getByText('Navigation').click();
    await expect.poll(() => events.at(-1)?.state).toBe('ambiguous');
    await send(page, 'purchase', 'late', ref);
    await page.goto(site + '/next');
    expect(events.some(e => e.digest)).toBe(false);
});

test('all ticket placements send an early visit and one validated Philadelphia handoff', async ({ context }) => {
    const events = await recordPilot(context);
    for (const [label, button] of Object.entries({
        Navigation: 'nav', 'Book Now': 'mobile', Menu: 'menu', Hero: 'hero', Final: 'final', Content: 'content',
    })) {
        const tab = await context.newPage();
        const count = events.length;
        const paths = { nav: '/philadelphia/faq', menu: '/es/philadelphia/contact', content: '/philadelphia/about' };
        await setup(tab, { path: paths[button] });
        await expect.poll(() => events.length).toBe(count + 1);
        const first = events[count];
        expect(first).toMatchObject({ v: 3, state: 'visit', locale: button === 'menu' ? 'es' : 'en',
            page: ({ nav: 'faq', menu: 'contact', content: 'about' })[button] || 'venue' });
        await tab.getByText(label, { exact: true }).click();
        await tab.frameLocator('iframe').getByText('Checkout fixture').waitFor();
        await expect.poll(() => events.length).toBe(count + 2);
        expect(events[count+1]).toMatchObject({ ...first, button, state: 'handoff' });
        expect(await tab.evaluate(() => window.dataLayer.filter(e => e.event === 'CHECKOUT_START')
            .map(e => e.parameters.DESTINATION_URL))).toEqual([home]);
        await tab.close();
    }
});

test('only approved US ROLLER paths can enroll, even when a different URL names the venue', async ({ page, context }) => {
    const calls = [];
    await context.route(site + '/api/booking-journey', route => {
        calls.push(route.request().method());
        return route.abort();
    });
    for (const path of ['/west-nyack', '/es/lincoln/about', '/brussels', '/edison', '/philadelphia-extra', '/philadelphia/houston',
        '/groups/inquire/lincoln/default', '/faq?location=philadelphia', '/philadelphia/unknown']) {
        await setup(page, { path });
        await page.evaluate(async () => (await import('/js/philadelphia-passive.js?v=5')).startPilot());
        expect(await page.evaluate(() => !!window.__tmBookingJourney)).toBe(false);
    }
    expect(calls).toEqual([]);
});

test('English and Spanish venue routes stay aligned with the US manifest and GTM guard', async ({ page }) => {
    await page.goto(site + '/philadelphia');
    const { buildLocationRouteManifest } = await import('../../scripts/lib/location-route-manifest.mjs');
    const { resolveSiteProfile } = await import('../../config/site-profiles.mjs');
    const us = buildLocationRouteManifest(resolveSiteProfile({ TM_SITE_PROFILE: 'us' }));
    const routes = venues.flatMap(venue => [
        ...us.PREFIXABLE_CANONICAL_PATHS.map(slug => '/' + venue.slug + slug),
        ...require('../../src/data/routes.json').routes.map(r => r.canonicalPath)
            .filter(p => p === '/' + venue.slug || p.startsWith('/' + venue.slug + '/')),
        ...Object.values(venue.groupFormUrls),
        '/group-form-thank-you/' + venue.slug + '/default', '/philadelphia/blog/sample', '/philadelphia/c/sample',
    ]);
    // Exercise the static hook against an isolated stub, without installing a tag.
    const forward = new Function('window', 'messageEvent', 'payload', hook);
    function forwards(pathname) {
        let called = false;
        forward({ location: { origin: site, pathname }, __tmBookingJourney: { observe() { called = true; } } }, {}, {});
        return called;
    }
    const labels = await page.evaluate(async routes => {
        const { bookingPage } = await import('/js/booking-pilot-scope.js');
        return Object.fromEntries(routes.map(route => [route, bookingPage(route)]));
    }, ['', '/es'].flatMap(prefix => routes.map(route => prefix + route)));
    for (const prefix of ['', '/es']) {
        for (const route of routes) {
            expect(labels[prefix + route], route).toBeTruthy();
            expect(forwards(prefix + route), route).toBe(true);
        }
        for (const route of ['/eindhoven', '/philadelphia-extra', '/groups/inquire/lincoln/default', '/about']) {
            expect(forwards(prefix + route)).toBe(false);
        }
    }
});

test('each approved venue binds only its own checkout and saves its own receipt', async ({ context }) => {
    test.setTimeout(45000);
    const { pilotDb, endpoint } = require('./pilot-db.cjs');
    const { db, mf } = await pilotDb();
    try {
        await db.prepare('UPDATE phl_run SET stopped=0').run();
        await context.route(endpoint, async route => {
            const req = route.request();
            const headers = await req.allHeaders();
            headers['sec-fetch-site'] ??= 'same-origin';
            const response = await mf.dispatchFetch(endpoint, {
                method: req.method(), headers, body: req.postData(),
            });
            await route.fulfill({ status: response.status, body: await response.text() });
        });
        expect(venues).toHaveLength(7);
        for (const venue of venues) {
            const page = await context.newPage();
            await setup(page, { venue, path: '/' + venue.slug + '/faq' });
            await page.waitForFunction(() => !!window.__tmBookingJourney);
            await page.getByText('Navigation').click();
            await page.frameLocator('iframe').getByText('Checkout fixture').waitFor();
            const target = venue.rollerCheckoutUrl;
            const id = createHash('sha256').update(venue.slug).digest().subarray(0, 16).toString('base64url');
            await send(page, 'page_view', 'start', undefined, target);
            await send(page, 'purchase', 'receipt', id, target);
            const expected = createHash('sha256').update(id).digest('hex');
            await expect.poll(() => db.prepare("SELECT json_extract(snapshot, '$.venue') AS venue FROM phl_snapshot WHERE digest=? AND disputed=0").bind(expected).first('venue')).toBe(venue.slug);
            await page.close();
        }
        expect(await db.prepare('SELECT COUNT(*) n FROM phl_grant').first('n')).toBe(1);
        expect(await db.prepare('SELECT COUNT(DISTINCT journey) n FROM phl_snapshot').first('n')).toBe(7);
    } finally { await mf.dispose(); }
});

test('a different venue destination cannot own the journey', async ({ page, context }) => {
    const events = await recordPilot(context);
    await setup(page, { path: '/es/houston/faq', venue: location });
    await page.waitForFunction(() => !!window.__tmBookingJourney);
    await page.getByText('Navigation').click();
    await page.frameLocator('iframe').getByText('Checkout fixture').waitFor();
    await send(page, 'page_view', 'wrong-start');
    await send(page, 'purchase', 'wrong-sale', ref);
    await expect.poll(() => events.map(e => e.state)).toEqual(['visit', 'unresolved']);
    expect(events[1]).toMatchObject({ venue: 'houston', locale: 'es', page: 'faq' });
    expect(events[1]).not.toHaveProperty('handoff');
});

test('a cached December grant needs server confirmation to continue and remains erasable', async ({ page, context }) => {
    const saved = { visitor: 'd0f589e5-ddbe-4fe9-81fa-a126c23d0100', proof: 'a'.repeat(64), expires: 1 };
    await page.goto(site + '/philadelphia');
    await page.evaluate(value => localStorage.setItem('tm.phl.passive.dec26', JSON.stringify(value)), saved);
    const calls = [];
    let approved = false;
    await context.route(site + '/api/booking-journey', route => {
        const req = route.request();
        if (req.method() === 'DELETE') calls.push('erased');
        else {
            const body = req.postDataJSON();
            calls.push(body.check === saved.visitor ? 'check' : body.state);
            if (body.check && !approved) return route.fulfill({ status: 403 });
            if (body.check) return route.fulfill({ status: 204, headers: {
                'X-TM-Expires': String(Math.floor(Date.now() / 1000) + 3600),
            } });
        }
        return route.fulfill({ status: 204 });
    });
    await setup(page);
    await expect.poll(() => calls.slice()).toEqual(['check']);
    approved = true;
    await setup(page);
    await expect.poll(() => calls.slice()).toEqual(['check', 'check', 'visit']);
    await page.evaluate(() => window.TMConsent.update({ analytics_storage: 'denied' }));
    await expect.poll(() => calls.at(-1)).toBe('erased');
});
