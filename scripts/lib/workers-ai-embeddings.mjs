// Embeds texts with Workers AI over the REST API, for the agent search build.
// Credentials: CLOUDFLARE_API_TOKEN (+ CLOUDFLARE_ACCOUNT_ID), or the local
// `wrangler login` session. Results are cached on disk by model and text hash,
// so a release only embeds passages that changed.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { EMBEDDING_DIMS, EMBEDDING_MODEL } from '../../functions/_shared/agent-search-semantic.mjs';

const API = 'https://api.cloudflare.com/client/v4';
const BATCH_SIZE = 50;
const CACHE_DIR = path.join(process.env.TM_EMBEDDING_CACHE_DIR || path.join(os.homedir(), '.cache', 'tm-agent-search'), EMBEDDING_MODEL.replace(/[^a-z0-9.-]+/gi, '_'));

function wranglerToken(cwd) {
  const bin = path.join(cwd, 'node_modules', '.bin', process.platform === 'win32' ? 'wrangler.cmd' : 'wrangler');
  const result = spawnSync(fs.existsSync(bin) ? bin : 'npx', fs.existsSync(bin) ? ['auth', 'token'] : ['wrangler', 'auth', 'token'], { cwd, encoding: 'utf8' });
  if (result.status !== 0) return '';
  return String(result.stdout || '').trim().split('\n').pop().trim();
}

async function api(token, pathname, init = {}) {
  const response = await fetch(`${API}${pathname}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success === false) {
    const message = body.errors?.map((e) => e.message).join('; ') || response.statusText;
    const error = new Error(`Cloudflare API ${pathname} returned ${response.status}: ${message}`);
    error.status = response.status;
    throw error;
  }
  return body.result;
}

// Returns { token, accountId } or null when no credentials are available.
export async function resolveCredentials(cwd = process.cwd()) {
  const token = String(process.env.CLOUDFLARE_API_TOKEN || '').trim() || wranglerToken(cwd);
  if (!token) return null;
  let accountId = String(process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  if (!accountId) {
    const accounts = await api(token, '/accounts');
    if (accounts.length !== 1) throw new Error(`Set CLOUDFLARE_ACCOUNT_ID: the Cloudflare login can see ${accounts.length} accounts.`);
    accountId = accounts[0].id;
  }
  return { token, accountId };
}

const keyFor = (text) => crypto.createHash('sha256').update(`${EMBEDDING_MODEL}\n${text}`).digest('hex');

function readCache(key) {
  try {
    const vector = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, key.slice(0, 2), `${key}.json`), 'utf8'));
    return Array.isArray(vector) && vector.length === EMBEDDING_DIMS ? vector : null;
  } catch {
    return null;
  }
}

function writeCache(key, vector) {
  const dir = path.join(CACHE_DIR, key.slice(0, 2));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${key}.json`), JSON.stringify(vector));
}

async function runBatch(credentials, texts) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const result = await api(credentials.token, `/accounts/${credentials.accountId}/ai/run/${EMBEDDING_MODEL}`, {
        method: 'POST',
        body: JSON.stringify({ text: texts }),
      });
      if (!Array.isArray(result?.data) || result.data.length !== texts.length) throw new Error('unexpected embedding response');
      return result.data;
    } catch (error) {
      if (attempt >= 4 || (error.status && error.status < 500 && error.status !== 429)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
}

// Embeds texts in order. Returns { vectors, embedded, cached }.
export async function embedTexts(credentials, texts) {
  const vectors = new Array(texts.length);
  const pending = [];
  texts.forEach((text, i) => {
    const cached = readCache(keyFor(text));
    if (cached) vectors[i] = cached;
    else pending.push(i);
  });
  for (let start = 0; start < pending.length; start += BATCH_SIZE) {
    const batch = pending.slice(start, start + BATCH_SIZE);
    const data = await runBatch(credentials, batch.map((i) => texts[i]));
    batch.forEach((i, k) => {
      vectors[i] = data[k];
      writeCache(keyFor(texts[i]), data[k]);
    });
  }
  return { vectors, embedded: pending.length, cached: texts.length - pending.length };
}
