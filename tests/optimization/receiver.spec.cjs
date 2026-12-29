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

test('checkpoints advance atomically, ignore stale retries and quarantine later contradictions', async () => {
    const { issueGrant } = await import('../../functions/_shared/booking-consent.mjs');
    const { endpoint, pilotDb } = require('./pilot-db.cjs');
    const { db, mf } = await pilotDb();
    try {
        await db.prepare('UPDATE phl_run SET stopped=0').run();
        const now = Math.floor(Date.now()/1000);
        const grant = await issueGrant(db, 'fixture', now-1, now+300);
        const send = async (row, proof = grant.proof) => (await mf.dispatchFetch(endpoint, {
            method: 'POST', headers: { Origin: new URL(endpoint).origin, 'X-TM-Grant': proof,
                'Content-Type': 'application/json' }, body: JSON.stringify(row),
        })).status;
        const start = { ...visit(), v: 2, visitor: grant.visitor, startedAt: now*1000 };
        const handoff = { ...start, state: 'handoff', handoff: randomUUID(), button: 'nav',
            clickedAt: start.startedAt + 1, handoffAt: start.startedAt + 2 };
        const bound = { ...handoff, state: 'bound' };
        const receipt = { ...bound, state: 'confirmed', digest: 'c'.repeat(64), confirmedAt: start.startedAt + 3 };
        const states = async () => (await db.prepare(`SELECT json_extract(snapshot,'$.state') AS state, disputed
            FROM phl_review WHERE json_extract(snapshot,'$.journey') = ? ORDER BY state`).bind(start.journey).all()).results;
        expect(await send(start)).toBe(204);
        expect(await send({ ...handoff, button: 'other' })).toBe(400);
        for (const button of ['hero', 'mobile', 'menu', 'final']) {
            const other = { ...handoff, button, journey: randomUUID(), handoff: randomUUID() };
            expect(await send({ ...start, journey: other.journey })).toBe(204);
            expect(await send(other)).toBe(204);
            expect(await send({ ...other, state: 'bound' })).toBe(204);
        }
        const expanded = { ...start, v: 3, journey: randomUUID(), page: 'faq', locale: 'es' };
        for (const invalid of [{ ...start, v: 3 }, { ...start, venue: 'houston' },
            { ...expanded, venue: 'lincoln' }, { ...expanded, venue: '__proto__' }, { ...expanded, locale: 'fr' },
            { ...expanded, page: 'houston' }, { ...expanded, page: '/faq?secret' }, { ...expanded, v: 4 }]) {
            expect(await send(invalid)).toBe(400);
        }
        const next = { ...handoff, ...expanded, state: 'handoff', button: 'content', handoff: randomUUID() };
        expect(await send(expanded)).toBe(204);
        expect(await send(next)).toBe(204);
        expect(await send(expanded)).toBe(204);
        expect(await send({ ...next, state: 'bound', page: 'about' })).toBe(409);
        expect(await send(handoff, 'f'.repeat(64))).toBe(403);
        await db.prepare('UPDATE phl_run SET stopped=1').run();
        expect(await send(handoff)).toBe(403);
        await db.prepare('UPDATE phl_run SET stopped=0').run();
        expect(await states()).toEqual([{ state: 'visit', disputed: 0 }]);
        expect(await send(bound)).toBe(204);
        expect(await states()).toEqual([{ state: 'bound', disputed: 0 }]);
        expect(await Promise.all([send(receipt),send(start),send(handoff),send(receipt)])).toEqual([204,204,204,204]);
        expect(await states()).toEqual([{ state: 'confirmed', disputed: 0 }]);
        expect(await send({ ...bound, state: 'ambiguous' })).toBe(409);
        expect(await states()).toEqual([{ state: 'ambiguous', disputed: 1 }, { state: 'confirmed', disputed: 1 }]);
    } finally { await mf.dispose(); }
});

test('high row IDs allow new visitors and snapshots while preserving the per-visitor limit', async () => {
    const { issueGrant } = await import('../../functions/_shared/booking-consent.mjs');
    const { db, mf } = await require('./pilot-db.cjs').pilotDb();
    const sec = Math.floor(Date.now() / 1000);
    const issue = () => issueGrant(db, 'fixture', sec - 1, sec + 300);
    try {
        await db.prepare('UPDATE phl_run SET stopped=0').run();
        const first = await issue();
        await db.prepare('UPDATE phl_grant SET rowid=75000').run();
        const second = await issue();
        const insert = visitor => db.prepare('INSERT INTO phl_snapshot(snapshot) VALUES (?)')
            .bind(JSON.stringify({ ...visit(), visitor }));
        await insert(first.visitor).run();
        await db.prepare('UPDATE phl_snapshot SET rowid=150000').run();
        await db.batch(Array.from({ length: 99 }, () => insert(first.visitor)));
        await expect(insert(first.visitor).run()).rejects.toThrow(/snapshot limit/);
        await insert(second.visitor).run();
        expect(await db.prepare('SELECT COUNT(*) n FROM phl_snapshot').first('n')).toBe(101);
    } finally { await mf.dispose(); }
});

test('approved extension carries full grants only and still enforces stop, withdrawal and purge', async () => {
    const { endpoint, pilotDb } = require('./pilot-db.cjs');
    const { issueGrant } = await import('../../functions/_shared/booking-consent.mjs');
    const { db, mf } = await pilotDb();
    const now = Math.floor(Date.now() / 1000);
    try {
        await db.prepare('UPDATE phl_run SET stopped=0').run();
        const oldEnd = await db.prepare('SELECT ends FROM phl_run').first('ends');
        const current = await issueGrant(db, 'fixture', now - 2, oldEnd);
        const earlier = await issueGrant(db, 'fixture', now - 2, oldEnd - 60);
        const check = grant => mf.dispatchFetch(endpoint, {
            method: 'POST', body: JSON.stringify({ check: grant.visitor }),
            headers: { Origin: new URL(endpoint).origin, 'Content-Type': 'application/json', 'X-TM-Grant': grant.proof },
        });
        const extension = oldEnd + 14 * 86400;
        const change = until => db.prepare('UPDATE phl_run SET extended_until=?, purge_at=?').bind(until, until + 600).run();
        expect(await issueGrant(db, 'fixture', now, extension)).toBeNull();
        await expect(change(extension + 1)).rejects.toThrow(/CHECK/);
        await change(extension);
        expect((await check(current)).headers.get('X-TM-Expires')).toBe(String(extension));
        expect((await check(earlier)).headers.get('X-TM-Expires')).toBe(String(oldEnd - 60));
        const added = await issueGrant(db, 'fixture', now, extension);
        expect(added.expires).toBe(extension);
        await db.prepare('UPDATE phl_run SET stopped=1').run();
        expect((await check(current)).status).toBe(403);
        const erased = await mf.dispatchFetch(endpoint, { method: 'DELETE',
            headers: { Origin: new URL(endpoint).origin, 'X-TM-Grant': current.proof } });
        expect(erased.status).toBe(204);
        await db.prepare('UPDATE phl_run SET stopped=0, extended_until=NULL').run();
        expect((await check(current)).status).toBe(403);
        expect((await check(added)).status).toBe(403);
        await db.prepare('UPDATE phl_run SET ends=unixepoch()-2, extended_until=unixepoch()-1, purge_at=unixepoch()').run();
        await db.prepare(readFileSync(path.join(root, 'scripts/optimization/receiver-purge.sql'), 'utf8')).run();
        expect(await db.prepare('SELECT COUNT(*) n FROM phl_grant').first('n')).toBe(0);
    } finally { await mf.dispose(); }
});
