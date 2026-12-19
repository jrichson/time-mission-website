// Counts page requests from named AI agents and search crawlers in D1 (table
// agent_visit_daily, migration 0004), one row per day, bot, path and status.
// These visitors do not run JavaScript, so GA4 never sees them. Only the bot's
// name is kept: no raw user agent, IP or query string. Browsers and unnamed
// clients are not logged. Logging never delays or changes a response.

export const VISIT_RETENTION_DAYS = 180;
const MAX_PATH = 200;
const PRUNE_CHANCE = 0.01;

// purpose: 'user' = fetched live because a person asked an assistant;
// 'ai-search' = indexing for an AI answer engine; 'training' = collecting
// model training data; 'search' = classic search engine (Bing also feeds
// ChatGPT search and Copilot). First match wins.
export const BOTS = [
  ['ChatGPT-User', 'OpenAI', 'user', /ChatGPT-User/i],
  ['OAI-SearchBot', 'OpenAI', 'ai-search', /OAI-SearchBot/i],
  ['GPTBot', 'OpenAI', 'training', /GPTBot/i],
  ['Claude-User', 'Anthropic', 'user', /Claude-User/i],
  ['Claude-SearchBot', 'Anthropic', 'ai-search', /Claude-SearchBot/i],
  ['ClaudeBot', 'Anthropic', 'training', /ClaudeBot|anthropic-ai|Claude-Web/i],
  ['Perplexity-User', 'Perplexity', 'user', /Perplexity-User/i],
  ['PerplexityBot', 'Perplexity', 'ai-search', /PerplexityBot/i],
  ['MistralAI-User', 'Mistral', 'user', /MistralAI-User/i],
  ['DuckAssistBot', 'DuckDuckGo', 'user', /DuckAssistBot/i],
  ['meta-externalfetcher', 'Meta', 'user', /meta-externalfetcher/i],
  ['meta-externalagent', 'Meta', 'training', /meta-externalagent|FacebookBot/i],
  ['Google-CloudVertexBot', 'Google', 'ai-search', /Google-CloudVertexBot/i],
  ['GoogleOther', 'Google', 'training', /GoogleOther/i],
  ['Googlebot', 'Google', 'search', /Googlebot/i],
  ['bingbot', 'Microsoft', 'search', /bingbot|BingPreview/i],
  ['Applebot', 'Apple', 'ai-search', /Applebot/i],
  ['Amazonbot', 'Amazon', 'ai-search', /Amazonbot/i],
  ['YouBot', 'You.com', 'ai-search', /YouBot/i],
  ['cohere-ai', 'Cohere', 'training', /cohere-ai|cohere-training-data-crawler/i],
  ['CCBot', 'Common Crawl', 'training', /CCBot/i],
  ['Bytespider', 'ByteDance', 'training', /Bytespider/i],
  ['DuckDuckBot', 'DuckDuckGo', 'search', /DuckDuckBot/i],
];

// Agents that drive a real browser sign their requests (Web Bot Auth). The
// user agent looks like Chrome, so the signature header is the only tell.
const SIGNED_AGENTS = [
  ['ChatGPT-Agent', 'OpenAI', 'user', /chatgpt\.com/i],
];

export function identifyBot(headers) {
  const signature = headers.get('signature-agent') || '';
  if (signature) {
    for (const [name, operator, purpose, pattern] of SIGNED_AGENTS) if (pattern.test(signature)) return { name, operator, purpose };
  }
  const ua = headers.get('user-agent') || '';
  if (!ua) return null;
  for (const [name, operator, purpose, pattern] of BOTS) if (pattern.test(ua)) return { name, operator, purpose };
  return null;
}

export function pathKind(pathname) {
  if (pathname === '/llms.txt' || pathname === '/llms-full.txt') return 'llms';
  if (pathname === '/robots.txt') return 'robots';
  if (/^\/sitemap[^/]*\.xml$/.test(pathname)) return 'sitemap';
  if (pathname.endsWith('.md')) return 'markdown';
  const last = pathname.slice(pathname.lastIndexOf('/') + 1);
  if (!last.includes('.') || last.endsWith('.html')) return 'page';
  return 'file';
}

// Our own endpoints: the search endpoint keeps its own log, and API calls
// are not page visits.
function skipPath(pathname) {
  return pathname.startsWith('/api/') || pathname === '/.well-known/search';
}

function siteHost(hostname) {
  return String(hostname || '').toLowerCase().replace(/^www\./, '');
}

export function buildVisitRow({ request, response, env, now = new Date() }) {
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return null;
  const url = new URL(request.url);
  // Only the live site: preview and local hosts would mix test traffic in.
  let origin;
  try { origin = new URL(env?.PUBLIC_SITE_ORIGIN || ''); } catch { return null; }
  if (siteHost(url.hostname) !== siteHost(origin.hostname)) return null;
  if (skipPath(url.pathname)) return null;
  const bot = identifyBot(request.headers);
  if (!bot) return null;
  let path = url.pathname;
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  const at = now.toISOString();
  return {
    day: at.slice(0, 10),
    at,
    bot: bot.name,
    operator: bot.operator,
    purpose: bot.purpose,
    path: path.slice(0, MAX_PATH),
    kind: pathKind(path),
    status: response.status,
  };
}

export async function writeVisitRow(db, row, { random = Math.random } = {}) {
  const statements = [
    db.prepare(
      `INSERT INTO agent_visit_daily (day, bot, operator, purpose, path, kind, status, hits, first_at, last_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT (day, bot, path, status) DO UPDATE SET hits = hits + 1, last_at = excluded.last_at`,
    ).bind(row.day, row.bot, row.operator, row.purpose, row.path, row.kind, row.status, row.at, row.at),
  ];
  if (random() < PRUNE_CHANCE) {
    const cutoff = new Date(Date.parse(row.at) - VISIT_RETENTION_DAYS * 86400000).toISOString().slice(0, 10);
    statements.push(db.prepare('DELETE FROM agent_visit_daily WHERE day < ?').bind(cutoff));
  }
  await db.batch(statements);
}

// Schedules the write after the response is sent.
export function logAgentVisit(context, response) {
  const db = context.env?.FORM_SUBMISSIONS_DB;
  if (!db?.prepare || typeof context.waitUntil !== 'function') return;
  let row;
  try {
    row = buildVisitRow({ request: context.request, response, env: context.env });
  } catch (error) {
    console.error('agent visit log skipped', error);
    return;
  }
  if (!row) return;
  context.waitUntil(writeVisitRow(db, row).catch((error) => console.error('agent visit log failed', error)));
}
