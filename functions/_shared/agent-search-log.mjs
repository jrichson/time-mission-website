// Records each agent site search in D1 (table agent_search_log, migration
// 0003) so we can see which agents use /.well-known/search and what they ask.
// Keeps the agent's name, never the raw user agent or the caller's IP, and
// removes email addresses and long digit runs (phone numbers, order numbers)
// from the query. Logging never delays or breaks a search.

export const LOG_RETENTION_DAYS = 180;
const MAX_LOGGED_QUERY = 300;
// Deleting old rows on about one search in 50 keeps the table bounded
// without a scheduled job.
const PRUNE_CHANCE = 0.02;

// First match wins, so list specific agents before the generic patterns.
const AGENTS = [
  ['time-mission-monitor', /TimeMissionMonitor/i],
  ['chatgpt', /ChatGPT-User|OAI-SearchBot|GPTBot|OpenAI/i],
  ['claude', /Claude-User|Claude-SearchBot|ClaudeBot|Anthropic/i],
  ['perplexity', /Perplexity/i],
  ['google', /Google-Extended|Googlebot|Google-InspectionTool|GoogleOther|Gemini/i],
  ['bing', /bingbot|BingPreview|Copilot/i],
  ['meta', /meta-externalagent|meta-externalfetcher|FacebookBot/i],
  ['apple', /Applebot/i],
  ['amazon', /Amazonbot/i],
  ['mistral', /MistralAI/i],
  ['duckduckgo', /DuckAssistBot|DuckDuckBot/i],
  ['you.com', /YouBot/i],
  ['cohere', /cohere-ai/i],
  ['bytedance', /Bytespider/i],
  ['test-tool', /Playwright|HeadlessChrome|vitest/i],
  ['script', /^(curl|Wget|python-requests|python-httpx|aiohttp|node-fetch|undici|axios|Go-http-client|okhttp|Java\/)/i],
  ['other-bot', /bot|crawler|spider|agent|fetch/i],
  ['browser', /Mozilla\/5\.0/i],
];

export function classifyAgent(userAgent) {
  const ua = String(userAgent || '').trim();
  if (!ua) return 'none';
  for (const [name, pattern] of AGENTS) if (pattern.test(ua)) return name;
  return 'other';
}

export function redactQuery(query) {
  return String(query || '')
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
    .replace(/\+?\d[\d\s().-]{6,}\d/g, '[number]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_LOGGED_QUERY);
}

export function buildLogRow({ request, query, lang, results, diagnostics, now = new Date() }) {
  const at = now.toISOString();
  const similarity = diagnostics?.bestSimilarity;
  return {
    at,
    day: at.slice(0, 10),
    agent: classifyAgent(request.headers.get('user-agent')),
    method: request.method.toUpperCase(),
    query: redactQuery(query),
    lang: lang || '',
    resultCount: results.length,
    topPath: results[0]?.path || '',
    keywordMatches: diagnostics?.keywordMatches ?? 0,
    bestSimilarity: typeof similarity === 'number' ? Math.round(similarity * 1000) / 1000 : null,
  };
}

export async function writeLogRow(db, row, { random = Math.random } = {}) {
  const statements = [
    db.prepare(
      `INSERT INTO agent_search_log (at, day, agent, method, query, lang, result_count, top_path, keyword_matches, best_similarity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(row.at, row.day, row.agent, row.method, row.query, row.lang, row.resultCount, row.topPath, row.keywordMatches, row.bestSimilarity),
  ];
  if (random() < PRUNE_CHANCE) {
    const cutoff = new Date(Date.parse(row.at) - LOG_RETENTION_DAYS * 86400000).toISOString().slice(0, 10);
    statements.push(db.prepare('DELETE FROM agent_search_log WHERE day < ?').bind(cutoff));
  }
  await db.batch(statements);
}

// Schedules the write after the response so the search answers at full speed.
export function logSearch(context, details) {
  const db = context.env?.FORM_SUBMISSIONS_DB;
  if (!db?.prepare) return;
  let row;
  try {
    row = buildLogRow({ request: context.request, ...details });
  } catch (error) {
    console.error('agent search log skipped', error);
    return;
  }
  const write = writeLogRow(db, row).catch((error) => console.error('agent search log failed', error));
  if (typeof context.waitUntil === 'function') context.waitUntil(write);
}
