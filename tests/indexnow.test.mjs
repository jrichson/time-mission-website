import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { INDEXNOW_KEY } from '../config/deployment-targets.mjs';
import {
  INDEXNOW_ENDPOINT,
  buildIndexNowManifest,
  changedUrls,
  contentHash,
  distFileForUrl,
  indexNowPayloads,
  notifyIndexNow,
  readIndexNowManifest,
  sitemapUrls,
  writeIndexNowFiles,
} from '../scripts/lib/indexnow.mjs';

const ORIGIN = 'https://www.timemission.com';
const dirs = [];

function makeDist(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'indexnow-'));
  dirs.push(dir);
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

function sitemap(paths) {
  return `<?xml version="1.0"?><urlset>${paths.map((p) => `<url><loc>${ORIGIN}${p}</loc></url>`).join('')}</urlset>`;
}

function page(body, head = '') {
  return `<html><head><title>T</title>${head}</head><body>${body}</body></html>`;
}

function fakeFetch(routes) {
  const calls = [];
  const impl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const handler = Object.entries(routes).find(([prefix]) => String(url).startsWith(prefix))?.[1];
    if (!handler) return new Response('missing', { status: 404 });
    return handler(url, init);
  };
  return { impl, calls };
}

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('IndexNow content fingerprint', () => {
  it('ignores build dates, scripts, styles, stylesheet links and asset versions', () => {
    const a = page('<p>Open 10-9</p><script src="/js/a.js?v=1"></script>', '<meta name="last-modified" content="2026-12-01"><link rel="stylesheet" href="/css/a.css?v=1"><style>a{}</style>');
    const b = page('<p>Open 10-9</p><script src="/js/a.js?v=2">x()</script>', '<meta name="last-modified" content="2026-12-14"><link rel="stylesheet" href="/css/b.css"><style>b{}</style>');
    expect(contentHash(a)).toBe(contentHash(b));
  });

  it('changes when visible text, JSON-LD or canonical/hreflang links change', () => {
    const base = page('<p>Open 10-9</p>', '<link rel="canonical" href="/a"><script type="application/ld+json">{"a":1}</script>');
    expect(contentHash(base)).not.toBe(contentHash(base.replace('10-9', '10-10')));
    expect(contentHash(base)).not.toBe(contentHash(base.replace('{"a":1}', '{"a":2}')));
    expect(contentHash(base)).not.toBe(contentHash(base.replace('href="/a"', 'href="/b"')));
  });
});

describe('IndexNow manifest', () => {
  it('maps sitemap URLs to built pages', () => {
    const dist = makeDist({ 'index.html': page('home'), 'about.html': page('about'), 'es/nashville.html': page('es') });
    expect(sitemapUrls(sitemap(['/', '/about']))).toEqual([`${ORIGIN}/`, `${ORIGIN}/about`]);
    expect(distFileForUrl(dist, `${ORIGIN}/`)).toBe(path.join(dist, 'index.html'));
    expect(distFileForUrl(dist, `${ORIGIN}/es/nashville`)).toBe(path.join(dist, 'es/nashville.html'));
    expect(distFileForUrl(dist, `${ORIGIN}/missing`)).toBe('');
  });

  it('writes the key file and a fingerprint for every sitemap page', () => {
    const dist = makeDist({ 'sitemap.xml': sitemap(['/', '/about']), 'index.html': page('home'), 'about.html': page('about') });
    const manifest = writeIndexNowFiles(dist, ORIGIN, INDEXNOW_KEY);
    expect(Object.keys(manifest.urls)).toEqual([`${ORIGIN}/`, `${ORIGIN}/about`]);
    expect(fs.readFileSync(path.join(dist, `${INDEXNOW_KEY}.txt`), 'utf8').trim()).toBe(INDEXNOW_KEY);
    expect(JSON.parse(fs.readFileSync(path.join(dist, 'indexnow-manifest.json'), 'utf8'))).toEqual(manifest);
  });

  it('fails the build when a sitemap URL has no page or another origin', () => {
    const missing = makeDist({ 'sitemap.xml': sitemap(['/gone']) });
    expect(() => buildIndexNowManifest(missing, ORIGIN)).toThrow(/has no built page/);
    const other = makeDist({ 'sitemap.xml': sitemap(['/']), 'index.html': page('home') });
    expect(() => buildIndexNowManifest(other, 'https://www.timemission.eu')).toThrow(/is not on/);
  });

  it('uses a key IndexNow accepts', () => {
    expect(INDEXNOW_KEY).toMatch(/^[a-zA-Z0-9-]{8,128}$/);
  });
});

describe('IndexNow changes', () => {
  const next = { version: 1, origin: ORIGIN, urls: { [`${ORIGIN}/`]: 'a', [`${ORIGIN}/about`]: 'b', [`${ORIGIN}/new`]: 'c' } };

  it('lists new and changed pages only', () => {
    const previous = { version: 1, origin: ORIGIN, urls: { [`${ORIGIN}/`]: 'a', [`${ORIGIN}/about`]: 'old', [`${ORIGIN}/removed`]: 'z' } };
    expect(changedUrls(previous, next)).toEqual([`${ORIGIN}/about`, `${ORIGIN}/new`]);
  });

  it('lists every page without a usable previous manifest', () => {
    expect(changedUrls(null, next)).toHaveLength(3);
    expect(changedUrls({ version: 0, origin: ORIGIN, urls: {} }, next)).toHaveLength(3);
    expect(changedUrls({ version: 1, origin: 'https://www.timemission.eu', urls: next.urls }, next)).toHaveLength(3);
  });

  it('builds payloads for the site host and key location', () => {
    expect(indexNowPayloads(ORIGIN, INDEXNOW_KEY, [`${ORIGIN}/about`])).toEqual([{
      host: 'www.timemission.com',
      key: INDEXNOW_KEY,
      keyLocation: `${ORIGIN}/${INDEXNOW_KEY}.txt`,
      urlList: [`${ORIGIN}/about`],
    }]);
  });
});

describe('IndexNow notification', () => {
  const previous = { version: 1, origin: ORIGIN, urls: { [`${ORIGIN}/`]: 'a', [`${ORIGIN}/about`]: 'b' } };
  const next = { version: 1, origin: ORIGIN, urls: { [`${ORIGIN}/`]: 'a', [`${ORIGIN}/about`]: 'changed' } };
  const keyLive = { [`${ORIGIN}/${INDEXNOW_KEY}.txt`]: () => new Response(`${INDEXNOW_KEY}\n`) };
  const quiet = () => {};

  it('submits only the changed pages once the key file is live', async () => {
    const { impl, calls } = fakeFetch({ ...keyLive, [INDEXNOW_ENDPOINT]: () => new Response('', { status: 202 }) });
    const result = await notifyIndexNow({ origin: ORIGIN, key: INDEXNOW_KEY, previous, next, fetchImpl: impl, log: quiet });
    expect(result.submitted).toBe(1);
    const post = calls.find((call) => call.url === INDEXNOW_ENDPOINT);
    expect(JSON.parse(post.init.body).urlList).toEqual([`${ORIGIN}/about`]);
  });

  it('submits nothing when no content changed', async () => {
    const { impl, calls } = fakeFetch(keyLive);
    const result = await notifyIndexNow({ origin: ORIGIN, key: INDEXNOW_KEY, previous, next: previous, fetchImpl: impl, log: quiet });
    expect(result.submitted).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it('skips without throwing when the key file never goes live', async () => {
    const { impl, calls } = fakeFetch({});
    const result = await notifyIndexNow({
      origin: ORIGIN, key: INDEXNOW_KEY, previous, next, fetchImpl: impl, log: quiet, waitOptions: { attempts: 2, delayMs: 1 },
    });
    expect(result.skipped).toBe('key file not live');
    expect(calls.some((call) => call.url === INDEXNOW_ENDPOINT)).toBe(false);
  });

  it('never throws when IndexNow rejects or the network fails', async () => {
    const rejected = fakeFetch({ ...keyLive, [INDEXNOW_ENDPOINT]: () => new Response('', { status: 403 }) });
    expect((await notifyIndexNow({ origin: ORIGIN, key: INDEXNOW_KEY, previous, next, fetchImpl: rejected.impl, log: quiet })).submitted).toBe(0);
    const broken = fakeFetch({ ...keyLive, [INDEXNOW_ENDPOINT]: () => { throw new Error('offline'); } });
    expect((await notifyIndexNow({ origin: ORIGIN, key: INDEXNOW_KEY, previous, next, fetchImpl: broken.impl, log: quiet })).skipped).toBe('error');
  });

  it('skips without throwing when the build has no manifest', async () => {
    const { impl, calls } = fakeFetch(keyLive);
    const result = await notifyIndexNow({
      origin: ORIGIN, key: INDEXNOW_KEY, previous, next: readIndexNowManifest(makeDist({})), fetchImpl: impl, log: quiet,
    });
    expect(result.skipped).toBe('origin mismatch');
    expect(calls).toHaveLength(0);
  });

  it('skips a build made for another origin', async () => {
    const { impl, calls } = fakeFetch(keyLive);
    const result = await notifyIndexNow({ origin: 'https://www.timemission.eu', key: INDEXNOW_KEY, previous, next, fetchImpl: impl, log: quiet });
    expect(result.skipped).toBe('origin mismatch');
    expect(calls).toHaveLength(0);
  });
});
