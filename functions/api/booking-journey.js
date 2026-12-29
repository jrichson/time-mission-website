import { issueGrant, pilotPages, pilotVenues, proofHash } from '../_shared/booking-consent.mjs';
import { readBoundedJson } from '../_shared/monitor-status.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const httpProbe = 'c484add3-4543-4c7d-b363-6fe48856ac7b';
const states = ['visit', 'unsupported', 'ambiguous', 'unresolved', 'handoff', 'bound', 'confirmed'];

// Match philadelphia-observer.js final states. Stable field order makes a reordered retry identical.
function snapshot(event) {
  if (!event || event.consent !== 'granted'
      || !states.includes(event.state) || event.journey === httpProbe) return null;
  const fields = ['venue', 'consent', 'state', 'visitor', 'journey', 'startedAt'];
  if (event.v !== 3 && event.venue !== 'philadelphia') return null;
  if (event.v === 2) fields.push('v');
  if (event.v === 3) {
    if (!pilotVenues.includes(event.venue)) return null;
    if (!pilotPages.includes(event.page) || !['en', 'es'].includes(event.locale)) return null;
    fields.push('v', 'page', 'locale');
  }
  const ids = [event.visitor, event.journey];
  const times = [event.startedAt];
  const handoff = ['handoff', 'bound', 'confirmed'].includes(event.state)
    || (['ambiguous', 'unresolved'].includes(event.state) && 'handoff' in event);
  if (handoff || event.state === 'unresolved' || (event.state === 'ambiguous' && 'button' in event)) {
    if (!['hero', 'mobile', 'nav', 'menu', 'final'].includes(event.button)
        && !(event.v === 3 && event.button === 'content')) return null;
    fields.push('button', 'clickedAt');
    times.push(event.clickedAt);
  }
  if (handoff) {
    ids.push(event.handoff);
    fields.push('handoff', 'handoffAt');
    times.push(event.handoffAt);
  }
  if (event.state === 'confirmed') {
    if (typeof event.digest !== 'string' || !/^[a-f0-9]{64}$/.test(event.digest)) return null;
    fields.push('digest', 'confirmedAt');
    times.push(event.confirmedAt);
  }
  if (new Set(ids).size !== ids.length || ids.some(id => typeof id !== 'string' || !uuid.test(id))) return null;
  if (times.some((t, i) => !Number.isSafeInteger(t) || t <= 0 || (i && t < times[i - 1]))) return null;
  if (Object.keys(event).length !== fields.length || !fields.every(key => Object.hasOwn(event, key))) return null;
  return JSON.stringify(event, fields);
}

function reply(status) {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
}

const path = '/api/booking-journey';

// A step may supersede only an earlier step with identical shared fields. Terminal
// disagreements must reach the existing quarantine trigger, including late conflicts.
function precedes(earlier, later) {
  const rank = row => `CASE json_extract(${row}, '$.state')
    WHEN 'visit' THEN 0 WHEN 'handoff' THEN 1 WHEN 'bound' THEN 2 ELSE 3 END`;
  return `json_extract(${earlier}, '$.v') IN (2, 3)
    AND ${rank(earlier)} < ${rank(later)}
    AND NOT EXISTS (
      SELECT key, value FROM json_each(${earlier}) WHERE key <> 'state'
      EXCEPT SELECT key, value FROM json_each(${later})
    )`;
}

async function pilot(request, db, event) {
  if (event?.profile === 'us_open' && event.analytics_storage === 'granted'
      && Object.keys(event).length === 2 && !request.headers.has('X-TM-Grant')) {
    if (request.headers.get('Sec-Fetch-Site') !== 'same-origin') return reply(403);
    const run = await db.prepare(`SELECT approval, unixepoch() AS now, ends FROM phl_window
      WHERE id = 1 AND stopped = 0 AND starts <= unixepoch() AND unixepoch() < ends`).first();
    if (!run) return reply(403);
    const grant = await issueGrant(db, run.approval, run.now, run.ends);
    return grant ? Response.json(grant, { headers: { 'Cache-Control': 'no-store' } }) : reply(403);
  }
  const hash = await proofHash(request.headers.get('X-TM-Grant'));
  if (!hash) return reply(403);
  if (!db) return reply(503);
  if (request.method === 'DELETE') {
    // An emergency stop never disables erasure. A repeated withdrawal is harmless.
    await db.prepare('DELETE FROM phl_grant WHERE proof_hash = ?').bind(hash).run();
    return reply(204);
  }

  if (typeof event?.check === 'string' && uuid.test(event.check) && Object.keys(event).length === 1) {
    const active = await db.prepare('SELECT valid_until FROM phl_active WHERE visitor = ? AND proof_hash = ?')
      .bind(event.check, hash).first();
    if (!active) return reply(403);
    const response = reply(204);
    response.headers.set('X-TM-Expires', String(active.valid_until));
    return response;
  }

  const body = snapshot(event);
  if (!body) return reply(400);
  const last = event.confirmedAt ?? event.handoffAt ?? event.clickedAt ?? event.startedAt;
  if (last > Date.now() + 60000) return reply(400);

  // One atomic batch, including the authorization check on removal. Only this
  // visitor's compatible, undisputed predecessor can be replaced.
  const gate = `EXISTS (SELECT 1 FROM phl_active WHERE visitor = ? AND proof_hash = ? AND granted_at * 1000 <= ?)`;
  const auth = [event.visitor, hash, event.startedAt];
  const sameJourney = 'journey = ? AND visitor = ? AND disputed = 0';
  const key = [event.journey, event.visitor];
  const newer = `EXISTS (SELECT 1 FROM phl_snapshot WHERE ${sameJourney} AND ${precedes('?1', 'snapshot')})`;
  const statements = [];
  if ((event.v === 2 || event.v === 3) && event.state !== 'visit') {
    statements.push(db.prepare(`DELETE FROM phl_snapshot WHERE ${precedes('snapshot', '?1')}
      AND ${sameJourney} AND ${gate}`).bind(body, ...key, ...auth));
  }
  statements.push(
    db.prepare(`INSERT INTO phl_snapshot(snapshot)
      SELECT ?1 WHERE ${gate} AND NOT ${newer}
      ON CONFLICT(snapshot) DO NOTHING`).bind(body, ...auth, ...key),
    db.prepare(`SELECT COALESCE((SELECT disputed FROM phl_snapshot WHERE snapshot = ?1),
      CASE WHEN ${newer} THEN 0 END) AS disputed WHERE ${gate}`).bind(body, ...key, ...auth),
  );
  const result = await db.batch(statements);
  const row = result.at(-1).results[0];
  if (row?.disputed == null) return reply(403);
  return reply(row.disputed === 0 ? 204 : 409);
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const enabled = env?.BOOKING_JOURNEY_MODE === 'us-roller-pilot';
  const erasing = request.method === 'DELETE' && env?.BOOKING_JOURNEY_MODE === 'withdraw-only';
  const live = (enabled || erasing) && url.origin === 'https://www.timemission.com';
  if (!live || url.pathname !== path || url.search) return reply(404);
  const removing = live && request.method === 'DELETE';
  if (request.method !== 'POST' && !removing) return reply(405);
  const headers = request.headers;
  if (headers.get('Origin') !== url.origin || headers.has('Cookie') || headers.has('Referer')
      || headers.has('Authorization') || (headers.has('Sec-Fetch-Site') && headers.get('Sec-Fetch-Site') !== 'same-origin')
      || (!removing && headers.get('Sec-GPC') === '1')) return reply(403);
  if (!removing && !/^application\/json(?:;\s*charset=utf-8)?$/i.test(headers.get('Content-Type') || '')) return reply(415);

  let event;
  if (!removing) {
    try { event = await readBoundedJson(request, 2048); }
    catch { return reply(400); }
    if (!event || typeof event !== 'object' || Array.isArray(event)) return reply(400);
  }
  try { return await pilot(request, env.BOOKING_JOURNEY_DB, event); }
  catch { return reply(503); }
}
