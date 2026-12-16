const { test, expect } = require('@playwright/test');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
// Keep the browser fixture in its launch window. The receiver has an independent clock.
const read = file => readFileSync(path.join(root, file), 'utf8')
    .replace('Date.UTC(2026, 11, 31)', 'Date.now() + 86400000');
const site = 'https://www.timemission.com';
const location = JSON.parse(read('data/locations.json')).locations.find(l => l.slug === 'philadelphia');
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
        if (url.href === home) return route.fulfill({ contentType: 'text/html', body: 'Checkout fixture' });
        if (url.origin !== site) return route.abort(); // Exercise the site's real fallback frame.
        if (['/js/philadelphia-observer.js', '/js/philadelphia-passive.js'].includes(url.pathname))
            return route.fulfill({ contentType: 'text/javascript', body: read(url.pathname.slice(1)) });
        return route.fulfill({ contentType: 'text/html', body: `<body data-location="philadelphia">
            <a class="mobile-book-btn" href="#" data-tm-booking-trigger data-tm-booking-kind="tickets"
               data-tm-location="philadelphia" data-tm-booking-url="${home}">Book Now</a></body>` });
    });
});

async function setup(page, options = {}) {
    await page.goto(site + '/philadelphia');
    await page.evaluate(opts => {
        window.__TM_TAGGING_CONFIG__ = { consent_profile: opts.profile || 'us_open' };
        window.__TM_CONSENT_STATE__ = { analytics_storage: opts.consent || 'granted' };
        if (opts.gpc) Object.defineProperty(navigator, 'globalPrivacyControl', { value: true });
    }, options);
    await page.evaluate(loc => {
        window.TM = { current: loc, get: () => loc, locations: [loc] };
        window.dataLayer = [];
    }, location);
    for (const name of ['a11y','consent-bridge','analytics','booking-journey','booking-frame',
        'booking-navigation-adapters','booking-controller']) {
        await page.addScriptTag({ content: read('js/' + name + '.js') });
    }
    await page.evaluate(() => window.TMBooking.attach(document, { pageLocationSlug: 'philadelphia' }));
    await page.addScriptTag({ content: listener() });
}

async function send(page, event, id, transaction_id) {
    const frame = page.frames().find(f => f.url() === home);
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
        const enter = async page => {
            await setup(page);
            await page.waitForFunction(() => !!window.__tmBookingJourney);
            expect(await page.evaluate(() => Object.keys(window.__tmBookingJourney || {}))).toEqual(['observe']);
        };
        await enter(page);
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
        await page.getByText('Book Now').click();
        await page.frameLocator('iframe').getByText('Checkout fixture').waitFor();
        await send(page, 'view_item_list', 'start');
        await page.waitForFunction(() => window.done.length === 1);
        await send(page, 'purchase', 'one', ref);
        await send(page, 'purchase', 'two', ref);
        await page.waitForFunction(() => window.done.length === 3);
        await page.goto(site + '/next');
        await expect.poll(() => statuses.slice()).toEqual([200, 204]);
        const rows = await db.prepare('SELECT snapshot FROM phl_review WHERE disputed=0').all();
        expect(rows.results).toHaveLength(1);
        expect(JSON.parse(rows.results[0].snapshot)).toMatchObject({ visitor: grant.visitor, digest, state: 'confirmed' });
        expect(rows.results[0].snapshot.includes(grant.proof)).toBe(false);
        await enter(page);
        const tab = await context.newPage();
        await enter(tab);
        expect(await db.prepare('SELECT COUNT(*) n FROM phl_grant').first('n')).toBe(1);
        await page.evaluate(() => window.TMConsent.update({ analytics_storage: 'denied' }));
        await tab.waitForFunction(() => !window.__tmBookingJourney);
        await tab.goto(site + '/next');
        await expect.poll(() => statuses.slice()).toEqual([200, 204, 204, 204, 204]);
        await page.goto(site + '/next');
        expect(await db.prepare('SELECT count(*) AS n FROM phl_snapshot').first('n')).toBe(0);
        expect(statuses).toHaveLength(5);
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
        await page.evaluate(async () => (await import('/js/philadelphia-passive.js?v=1')).philadelphia());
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
