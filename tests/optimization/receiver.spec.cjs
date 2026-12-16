const { test, expect } = require('@playwright/test');
const { randomUUID, createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const visit = () => ({ venue: 'philadelphia', consent: 'granted', state: 'visit',
    visitor: randomUUID(), journey: randomUUID(), startedAt: 10 });
const purchase = (ref = randomUUID()) => ({ ...visit(), state: 'confirmed', button: 'hero', clickedAt: 11,
    handoff: randomUUID(), handoffAt: 12, digest: createHash('sha256').update(ref).digest('hex'), confirmedAt: 14 });

test('approval, consent, conflicts, stop and erasure on the pilot path', async () => {
    const { issueGrant } = await import('../../functions/_shared/booking-consent.mjs');
    const { endpoint, pilotDb } = require('./pilot-db.cjs');
    const { db, mf } = await pilotDb();
    const now = Date.now();
    const sec = Math.floor(now / 1000);
    const issue = (approval = 'fixture') => issueGrant(db, approval, sec - 1, sec + 300);
    const status = async (grant, body) => {
        const response = await mf.dispatchFetch(endpoint, {
            method: body ? 'POST' : 'DELETE',
            headers: { Origin: new URL(endpoint).origin, 'X-TM-Grant': grant.proof, 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        return response.status;
    };
    const count = () => db.prepare('SELECT count(*) AS n FROM phl_snapshot').first('n');
    try {
        const register = (headers, extra = {}) => mf.dispatchFetch(endpoint, {
            method: 'POST', headers: { Origin: new URL(endpoint).origin, 'Content-Type': 'application/json',
                'Sec-Fetch-Site': 'same-origin', ...headers },
            body: JSON.stringify({ profile: 'us_open', analytics_storage: 'granted', ...extra }),
        });
        expect(await issue()).toBeNull();
        expect((await register()).status).toBe(403);
        await db.prepare('UPDATE phl_run SET stopped=0').run();
        expect((await register({ 'Sec-GPC': '1' })).status).toBe(403);
        expect((await register({ 'Sec-Fetch-Site': 'same-site' })).status).toBe(403);
        expect((await register({}, { analytics_storage: 'denied' })).status).toBe(403);
        expect((await register({}, { extra: 1 })).status).toBe(403);
        expect(await issue('wrong')).toBeNull();
        expect(await issueGrant(db, 'fixture', sec, sec + 7200)).toBeNull();
        const a = await issue(), b = await issue();
        const row = { ...purchase(), visitor: a.visitor, startedAt: now,
            clickedAt: now + 1, handoffAt: now + 2, confirmedAt: now + 3 };
        expect(await status(a, { check: a.visitor })).toBe(204);
        expect(await status(b, row)).toBe(403);
        for (const invalid of [{ guest: 'excluded' }, { consent: 'denied' }, { visitor: [a.visitor] },
            { venue: 'other' }, { state: 'pending' }, { button: 'unknown' }, { digest: 'raw' }, { startedAt: 1.5 }])
            expect(await status(a, { ...row, ...invalid })).toBe(400);
        expect(await status(a, { ...row, startedAt: 10 })).toBe(403);
        expect(await status(a, { ...row, confirmedAt: now + 120000 })).toBe(400);
        expect(await count()).toBe(0);
        expect(await Promise.all([status(a, row), status(a, row)])).toEqual([204, 204]);
        expect(await count()).toBe(1);
        const clash = { ...row, visitor: b.visitor, journey: randomUUID(), handoff: randomUUID() };
        expect(await status(b, clash)).toBe(409);
        expect(await db.prepare('SELECT sum(disputed) AS n FROM phl_review').first('n')).toBe(2);
        expect(await status(b)).toBe(204);
        expect(await count()).toBe(1);
        expect(await status(a, row)).toBe(409);
        expect(await status(b, clash)).toBe(403);
        await db.prepare('UPDATE phl_run SET stopped=1').run();
        expect(await status(a, { check: a.visitor })).toBe(403);
        expect(await status(a, { ...visit(), visitor: a.visitor, startedAt: now })).toBe(403);
        expect(await db.prepare('SELECT count(*) AS n FROM phl_review').first('n')).toBe(0);
        expect(await count()).toBe(1);
        expect(await status(a)).toBe(204);
        expect(await status(a)).toBe(204);
        expect(await count()).toBe(0);

        // Advance the stored run window, without changing the host clock.
        await db.prepare('UPDATE phl_run SET stopped=0').run();
        const c = await issue();
        const visitRow = { ...visit(), visitor: c.visitor, startedAt: now };
        expect(await status(c, visitRow)).toBe(204);
        const purge = readFileSync(path.join(root, 'scripts/optimization/receiver-purge.sql'), 'utf8');
        await db.prepare(purge).run();
        expect(await count()).toBe(1);
        await db.prepare('UPDATE phl_run SET ends=unixepoch()-1, purge_at=unixepoch()').run();
        expect(await status(c, { check: c.visitor })).toBe(403);
        expect(await status(c, visitRow)).toBe(403);
        expect(await db.prepare('SELECT count(*) AS n FROM phl_review').first('n')).toBe(0);
        await db.prepare(purge).run();
        expect(await count()).toBe(0);
        expect(await db.prepare('SELECT count(*) AS n FROM phl_grant').first('n')).toBe(0);
    } finally { await mf.dispose(); }
});

test('restart isolates interrupted traffic and respects the original grant expiry and erasure', async () => {
    const { issueGrant } = await import('../../functions/_shared/booking-consent.mjs');
    const { endpoint, pilotDb } = require('./pilot-db.cjs');
    const { db, mf } = await pilotDb();
    try {
        const now = Math.floor(Date.now() / 1000);
        await db.prepare('UPDATE phl_run SET stopped=0').run();
        const grant = await issueGrant(db, 'fixture', now - 50, now + 300);
        const send = async body => (await mf.dispatchFetch(endpoint, {
            method: body ? 'POST' : 'DELETE',
            headers: { Origin: new URL(endpoint).origin, 'Content-Type': 'application/json', 'X-TM-Grant': grant.proof },
            body: JSON.stringify(body),
        })).status;
        const row = sec => ({ ...visit(), visitor: grant.visitor, startedAt: sec * 1000 });
        expect(await send(row(now - 40))).toBe(204);
        await db.prepare('UPDATE phl_snapshot SET received=?').bind(now - 30).run();
        await db.prepare('UPDATE phl_run SET starts=?').bind(now - 10).run();
        expect(await db.prepare('SELECT count(*) FROM phl_review').first('count(*)')).toBe(0);
        expect(await send(row(now - 20))).toBe(403);
        expect(await send(row(now))).toBe(204);
        expect(await db.prepare('SELECT count(*) FROM phl_review').first('count(*)')).toBe(1);
        expect(await db.prepare('SELECT count(*) FROM phl_snapshot').first('count(*)')).toBe(2);
        expect(await db.prepare('SELECT expires FROM phl_grant').first('expires')).toBe(now + 300);
        await db.prepare('UPDATE phl_grant SET expires=?').bind(now - 1).run();
        expect(await send(row(now))).toBe(403);
        expect(await send()).toBe(204);
        expect(await db.prepare('SELECT count(*) FROM phl_snapshot').first('count(*)')).toBe(0);
    } finally { await mf.dispose(); }
});
