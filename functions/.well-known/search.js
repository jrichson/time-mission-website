// GET /.well-known/search?q=…  (also QUERY with a text or JSON body)
// Site search for AI agents: keyword ranking (functions/_shared/agent-search.mjs)
// fused with semantic ranking (functions/_shared/agent-search-semantic.mjs).
import {
  AGENT_SEARCH_INDEX_PATH,
  AGENT_SEARCH_INDEX_VERSION,
  DEFAULT_RESULT_LIMIT,
  MAX_QUERY_LENGTH,
  MAX_RESULT_LIMIT,
  formatResultsMarkdown,
  usageMarkdown,
} from '../_shared/agent-search.mjs';
import { EMBEDDING_DIMS, embedQuery, hybridSearch } from '../_shared/agent-search-semantic.mjs';
import { logSearch } from '../_shared/agent-search-log.mjs';

const ALLOWED_METHODS = 'GET, HEAD, QUERY, OPTIONS';
const MAX_BODY_BYTES = 4096;

// Parsed once per isolate. Keyed by the deployment's index URL so a new
// deploy (new isolate) never serves a stale index.
let cachedIndex = null;
let cachedIndexKey = '';
let cachedVectors = null;
let cachedVectorsKey = '';

async function loadIndex(context) {
  const indexUrl = new URL(AGENT_SEARCH_INDEX_PATH, context.request.url).toString();
  if (cachedIndex && cachedIndexKey === indexUrl) return cachedIndex;
  if (!context.env?.ASSETS?.fetch) throw new Error('ASSETS binding unavailable');
  const response = await context.env.ASSETS.fetch(new Request(indexUrl));
  if (!response.ok) throw new Error(`index fetch returned ${response.status}`);
  const index = await response.json();
  if (index?.version !== AGENT_SEARCH_INDEX_VERSION) throw new Error('index version mismatch');
  cachedIndex = index;
  cachedIndexKey = indexUrl;
  return index;
}

// The semantic vectors listed in the index, or null (keyword search only)
// when the index has none or they cannot be loaded.
async function loadVectors(context, index) {
  const semantic = index.semantic;
  if (!semantic?.path) return null;
  const vectorsUrl = new URL(semantic.path, context.request.url).toString();
  if (cachedVectors && cachedVectorsKey === `${vectorsUrl}|${semantic.sha256}`) return cachedVectors;
  try {
    const response = await context.env.ASSETS.fetch(new Request(vectorsUrl));
    if (!response.ok) throw new Error(`vectors fetch returned ${response.status}`);
    const vectors = new Int8Array(await response.arrayBuffer());
    if (vectors.length !== semantic.count * EMBEDDING_DIMS) throw new Error('vector file size does not match the index');
    cachedVectors = vectors;
    cachedVectorsKey = `${vectorsUrl}|${semantic.sha256}`;
    return vectors;
  } catch (error) {
    console.error('agent search vectors unavailable', error);
    return null;
  }
}

function markdown(body, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': status === 200 ? 'public, max-age=300' : 'no-store',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
      Vary: 'Accept',
      ...extraHeaders,
    },
  });
}

async function readQueryBody(request) {
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_BODY_BYTES) return { error: 'Request body too large.' };
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return { error: 'Request body too large.' };
  const type = (request.headers.get('content-type') || '').toLowerCase();
  if (type.includes('application/json')) {
    try {
      const parsed = JSON.parse(raw);
      return { q: parsed?.q, limit: parsed?.limit, lang: parsed?.lang };
    } catch {
      return { error: 'Body is not valid JSON. Send {"q": "..."}.' };
    }
  }
  return { q: raw };
}

function clampLimit(value) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_RESULT_LIMIT;
  return Math.min(n, MAX_RESULT_LIMIT);
}

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        Allow: ALLOWED_METHODS,
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': ALLOWED_METHODS,
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
      },
    });
  }
  if (!['GET', 'HEAD', 'QUERY'].includes(method)) {
    return markdown(usageMarkdown(url.origin), 405, { Allow: ALLOWED_METHODS });
  }

  let params = {
    q: url.searchParams.get('q'),
    limit: url.searchParams.get('limit'),
    lang: url.searchParams.get('lang'),
  };
  if (method === 'QUERY') {
    const body = await readQueryBody(request);
    if (body.error) return markdown(`${body.error}\n\n${usageMarkdown(url.origin)}`, 400);
    params = { q: body.q ?? params.q, limit: body.limit ?? params.limit, lang: body.lang ?? params.lang };
  }

  const q = typeof params.q === 'string' ? params.q.trim() : '';
  if (!q) return markdown(usageMarkdown(url.origin), 400);
  if (q.length > MAX_QUERY_LENGTH) {
    return markdown(`Query too long (max ${MAX_QUERY_LENGTH} characters).\n`, 400);
  }
  const lang = typeof params.lang === 'string' && /^[a-z]{2}(-[a-z]{2})?$/i.test(params.lang) ? params.lang : '';

  let index;
  try {
    index = await loadIndex(context);
  } catch (error) {
    console.error('agent search index unavailable', error);
    return markdown('Search is temporarily unavailable. Start from /llms.txt instead.\n', 503, { 'Retry-After': '60' });
  }

  // Semantic matching needs the vectors and one Workers AI call; if either is
  // unavailable the search answers with keyword results alone.
  const vectors = await loadVectors(context, index);
  const queryVector = vectors ? await embedQuery(context.env?.AI, q) : null;
  const diagnostics = {};
  const results = hybridSearch(index, q, { vectors, queryVector, limit: clampLimit(params.limit), lang, diagnostics });
  if (method !== 'HEAD') logSearch(context, { query: q, lang, results, diagnostics });
  const body = formatResultsMarkdown(q, results);
  return markdown(method === 'HEAD' ? null : body);
}
