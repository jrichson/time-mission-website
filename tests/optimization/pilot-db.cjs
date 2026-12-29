const { Miniflare, convertV4MiniflareOptions } = require('miniflare');
const { buildSync } = require('esbuild');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const endpoint = 'https://www.timemission.com/api/booking-journey';

// dispatchFetch runs the production-origin guard in workerd without contacting the site.
async function pilotDb() {
    const script = buildSync({
        stdin: { resolveDir: root, contents: `
            import { onRequest } from './functions/api/booking-journey.js';
            export default {fetch(request, env) { return onRequest({ request, env }); }};
        ` },
        bundle: true, format: 'esm', write: false,
    }).outputFiles[0].text;
    const mf = new Miniflare(convertV4MiniflareOptions({
        host: '127.0.0.1', port: 0, cf: false, modules: true, script, compatibilityDate: '2026-05-09',
        bindings: { BOOKING_JOURNEY_MODE: 'us-roller-pilot' }, d1Databases: ['BOOKING_JOURNEY_DB'],
    }));
    try {
        const db = await mf.getD1Database('BOOKING_JOURNEY_DB');
        for (const file of ['receiver-pilot.sql', 'receiver-extension.sql']) {
            const sql = readFileSync(path.join(root, 'scripts/optimization', file), 'utf8');
            for (const statement of sql.trim().split(/;\n\n/)) await db.prepare(statement).run();
        }
        await db.prepare(`INSERT INTO phl_run (id, approval, starts, ends, purge_at)
            VALUES (1, 'fixture', unixepoch()-60, unixepoch()+600, unixepoch()+900)`).run();
        return { db, mf };
    } catch (error) {
        await mf.dispose();
        throw error;
    }
}
module.exports = { pilotDb, endpoint };
