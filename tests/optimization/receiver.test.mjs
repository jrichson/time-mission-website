import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { onRequest } from '../../functions/api/booking-journey.js';
import { pilotPages, pilotVenues } from '../../functions/_shared/booking-consent.mjs';
import { checkouts, pageLabels } from '../../js/booking-pilot-scope.js';

it('keeps the isolated receiver and browser pilot scopes identical', () => {
  expect(new Set(pilotVenues)).toEqual(new Set(Object.keys(checkouts)));
  expect(new Set(pilotPages)).toEqual(new Set(pageLabels));
});

const origin = 'https://www.timemission.com';
const path = '/api/booking-journey';
const visit = { venue: 'philadelphia', consent: 'granted', state: 'visit',
  visitor: randomUUID(), journey: randomUUID(), startedAt: 10 };

async function receive(body, { url = origin + path, headers, mode = 'us-roller-pilot', method = 'POST' } = {}) {
  const request = new Request(url, { method, body, duplex: 'half',
    headers: { Origin: origin, 'Content-Type': 'application/json', ...headers } });
  const response = await onRequest({ request, env: { BOOKING_JOURNEY_MODE: mode } });
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(response.body).toBeNull();
  return response.status;
}

it('is off by default and refuses preview hosts and query strings', async () => {
  const request = new Request(origin + path);
  expect((await onRequest({ request, env: {} })).status).toBe(404);
  for (const options of [{ mode: 'on' }, { mode: 'philadelphia' }, { url: 'http://127.0.0.1:8788' + path },
    { url: 'https://preview.pages.dev' + path }, { url: origin + path + '?extra=1' }]) {
    expect(await receive('{}', options)).toBe(404);
  }
});

it('rejects cross-origin, credentialed and unexpected requests', async () => {
  for (const headers of [{ Origin: '' }, { Origin: 'https://example.org' }, { Cookie: 'x=y' },
    { Referer: origin }, { Authorization: 'test' }]) expect(await receive('{}', { headers })).toBe(403);
  expect(await receive(undefined, { method: 'GET' })).toBe(405);
  expect(await receive('{}', { headers: { 'Content-Type': 'text/plain' } })).toBe(415);
});

it('bounds the decoded request without relying on Content-Length', async () => {
  const stream = new ReadableStream({ start(controller) {
    controller.enqueue(new TextEncoder().encode(JSON.stringify(visit)));
    controller.enqueue(new Uint8Array(2048).fill(32));
    controller.close();
  } });
  for (const body of [stream, '{', new Uint8Array([0xff]), 'null', '[]']) expect(await receive(body)).toBe(400);
});

it('keeps production opt-in separate from local and withdrawal-only modes', async () => {
  const site = 'https://www.timemission.com';
  const post = (headers = {}, mode = 'us-roller-pilot', method = 'POST') => receive(
    method === 'DELETE' ? undefined : JSON.stringify(visit),
    { url: site + path, method, mode, headers: { Origin: site, ...headers } });
  expect(await post()).toBe(403);
  const proof = { 'X-TM-Grant': 'a'.repeat(64) };
  expect(await post(proof)).toBe(503);
  expect(await post({ ...proof, Origin: 'null' })).toBe(403);
  expect(await post({ ...proof, 'Sec-Fetch-Site': 'cross-site' })).toBe(403);
  expect(await post({ ...proof, 'Sec-GPC': '1' })).toBe(403);
  expect(await post(proof, 'local')).toBe(404);
  expect(await post(proof, 'withdraw-only')).toBe(404);
  expect(await post({ ...proof, 'Sec-GPC': '1' }, 'withdraw-only', 'DELETE')).toBe(503);
  expect(await post({ ...proof, Cookie: 'unwanted=1' })).toBe(403);
});
