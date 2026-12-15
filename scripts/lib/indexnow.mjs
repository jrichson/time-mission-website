/**
 * IndexNow (https://www.indexnow.org): tell Bing, Yandex, Seznam, Naver and Yep
 * which pages changed in a deploy, so they re-crawl them now instead of waiting.
 *
 * The build writes two files into dist:
 *   /<key>.txt               the key, which proves the site owns the submissions
 *   /indexnow-manifest.json  a content fingerprint for every page in the sitemap
 *
 * After a production deploy, the deploy script compares the new manifest with
 * the one that was live before and submits only the pages whose content changed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
export const INDEXNOW_MANIFEST_PATH = 'indexnow-manifest.json';
export const INDEXNOW_MANIFEST_VERSION = 1;
// The protocol allows up to 10,000 URLs per request.
const MAX_URLS_PER_REQUEST = 10_000;

export function indexNowKeyFile(key) {
  return `${key}.txt`;
}

/**
 * Reduce a page to what a search engine indexes, so a release that only
 * changes build dates, CSS bundles or tracking scripts does not count as an edit.
 */
export function normalizeHtmlForIndexNow(html) {
  return String(html || '')
    // Pages without a git date get the build date here on every build.
    .replace(/<meta\s+name="last-modified"[^>]*>/gi, '')
    // Scripts and styles, except JSON-LD, which carries indexable facts.
    .replace(/<script\b(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    // Stylesheets, preloads and icons; canonical and hreflang links stay.
    .replace(/<link\b(?![^>]*\brel="(?:canonical|alternate)")[^>]*>/gi, '')
    // Cache-busting query strings on asset URLs.
    .replace(/\?v=[\w.-]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function contentHash(html) {
  return createHash('sha256').update(normalizeHtmlForIndexNow(html)).digest('hex').slice(0, 32);
}

export function sitemapUrls(xml) {
  return [...String(xml || '').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((match) =>
    match[1].replace(/&amp;/g, '&'),
  );
}

/** The built HTML file a sitemap URL serves, or '' when there is none. */
export function distFileForUrl(distDir, url) {
  const pathname = decodeURIComponent(new URL(url).pathname).replace(/^\/+|\/+$/g, '');
  const candidates = pathname ? [`${pathname}.html`, `${pathname}/index.html`] : ['index.html'];
  for (const candidate of candidates) {
    const file = path.join(distDir, candidate);
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  }
  return '';
}

/** Fingerprint every sitemap page in dist. Throws if a sitemap URL has no page. */
export function buildIndexNowManifest(distDir, origin) {
  const sitemapPath = path.join(distDir, 'sitemap.xml');
  if (!fs.existsSync(sitemapPath)) throw new Error('dist/sitemap.xml is missing.');
  const urls = {};
  const problems = [];
  for (const url of sitemapUrls(fs.readFileSync(sitemapPath, 'utf8'))) {
    if (new URL(url).origin !== origin) {
      problems.push(`${url} is not on ${origin}`);
      continue;
    }
    const file = distFileForUrl(distDir, url);
    if (!file) {
      problems.push(`${url} has no built page`);
      continue;
    }
    urls[url] = contentHash(fs.readFileSync(file, 'utf8'));
  }
  if (problems.length) throw new Error(`IndexNow manifest: ${problems.join('; ')}`);
  if (!Object.keys(urls).length) throw new Error('IndexNow manifest: the sitemap lists no pages.');
  return { version: INDEXNOW_MANIFEST_VERSION, origin, urls };
}

export function writeIndexNowFiles(distDir, origin, key) {
  const manifest = buildIndexNowManifest(distDir, origin);
  fs.writeFileSync(path.join(distDir, indexNowKeyFile(key)), `${key}\n`, 'utf8');
  fs.writeFileSync(path.join(distDir, INDEXNOW_MANIFEST_PATH), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return manifest;
}

/** The manifest this build wrote, or null when it is missing or unreadable. */
export function readIndexNowManifest(distDir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(distDir, INDEXNOW_MANIFEST_PATH), 'utf8'));
  } catch {
    return null;
  }
}

function usableManifest(manifest, origin) {
  return Boolean(
    manifest &&
      manifest.version === INDEXNOW_MANIFEST_VERSION &&
      manifest.origin === origin &&
      manifest.urls &&
      typeof manifest.urls === 'object',
  );
}

/**
 * Pages that are new or whose content changed. Without a usable previous
 * manifest (the first deploy, or a format change) every page counts.
 */
export function changedUrls(previous, next) {
  const before = usableManifest(previous, next.origin) ? previous.urls : {};
  return Object.entries(next.urls)
    .filter(([url, hash]) => before[url] !== hash)
    .map(([url]) => url);
}

/** The manifest the live site serves now, or null if there is none yet. */
export async function fetchLiveManifest(origin, { fetchImpl = fetch } = {}) {
  try {
    const response = await fetchImpl(`${origin}/${INDEXNOW_MANIFEST_PATH}?ts=${Date.now()}`, {
      headers: { 'cache-control': 'no-cache' },
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Search engines fetch the key file to check a submission, so wait until it is live. */
export async function waitForKeyFile(origin, key, { fetchImpl = fetch, attempts = 12, delayMs = 5_000 } = {}) {
  const url = `${origin}/${indexNowKeyFile(key)}?ts=`;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetchImpl(`${url}${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
      if (response.ok && (await response.text()).trim() === key) return true;
    } catch {
      // Try again.
    }
    if (attempt < attempts) await sleep(delayMs);
  }
  return false;
}

export function indexNowPayloads(origin, key, urls) {
  const payloads = [];
  for (let start = 0; start < urls.length; start += MAX_URLS_PER_REQUEST) {
    payloads.push({
      host: new URL(origin).host,
      key,
      keyLocation: `${origin}/${indexNowKeyFile(key)}`,
      urlList: urls.slice(start, start + MAX_URLS_PER_REQUEST),
    });
  }
  return payloads;
}

/** Submit URLs; resolves to the HTTP statuses. 200 and 202 mean accepted. */
export async function submitIndexNow(origin, key, urls, { fetchImpl = fetch } = {}) {
  const statuses = [];
  for (const payload of indexNowPayloads(origin, key, urls)) {
    const response = await fetchImpl(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
    });
    statuses.push(response.status);
  }
  return statuses;
}

/**
 * Submit the pages a deploy changed. Never throws: IndexNow is a hint to search
 * engines, so a failure here only logs a warning and the deploy stands.
 */
export async function notifyIndexNow({ origin, key, previous, next, fetchImpl = fetch, log = console.log, waitOptions } = {}) {
  try {
    if (next?.origin !== origin) {
      log(next ? `IndexNow: skipped; this build is for ${next.origin}, not ${origin}.` : 'IndexNow: skipped; this build has no indexnow-manifest.json.');
      return { submitted: 0, skipped: 'origin mismatch' };
    }
    const urls = changedUrls(previous, next);
    if (!urls.length) {
      log('IndexNow: no page content changed; nothing to submit.');
      return { submitted: 0 };
    }
    if (!(await waitForKeyFile(origin, key, { fetchImpl, ...waitOptions }))) {
      log(`IndexNow: skipped; ${origin}/${indexNowKeyFile(key)} is not live yet.`);
      return { submitted: 0, skipped: 'key file not live' };
    }
    const statuses = await submitIndexNow(origin, key, urls, { fetchImpl });
    const accepted = statuses.every((status) => status === 200 || status === 202);
    const scope = usableManifest(previous, next.origin) ? 'changed' : 'all (no previous manifest)';
    log(
      accepted
        ? `IndexNow: submitted ${urls.length} ${scope} page(s) for ${origin}.`
        : `IndexNow: submission for ${origin} answered ${statuses.join(', ')}; the deploy is unaffected.`,
    );
    return { submitted: accepted ? urls.length : 0, statuses, urls };
  } catch (error) {
    log(`IndexNow: skipped (${error instanceof Error ? error.message : error}); the deploy is unaffected.`);
    return { submitted: 0, skipped: 'error' };
  }
}
