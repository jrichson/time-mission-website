import { describe, expect, it } from 'vitest';

import { buildVisitRow, identifyBot, logAgentVisit, pathKind, writeVisitRow } from '../functions/_shared/agent-visits.mjs';
import { onRequest } from '../functions/_middleware.js';

const env = (db) => ({ PUBLIC_SITE_ORIGIN: 'https://www.timemission.com', FORM_SUBMISSIONS_DB: db });
const UA = {
  chatgptUser: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
  gptbot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot',
  claudeSearch: 'Mozilla/5.0 (compatible; Claude-SearchBot/1.0; +Claude-SearchBot@anthropic.com)',
  claudeBot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
  googlebot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  chrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
};

function fakeDb({ fail = false } = {}) {
  const batches = [];
  return {
    batches,
    prepare(sql) { return { bind: (...args) => ({ sql, args }) }; },
    async batch(statements) {
      if (fail) throw new Error('no such table: agent_visit_daily');
      batches.push(statements);
    },
  };
}

async function visit(url, { ua = '', headers = {}, method = 'GET', db = fakeDb(), status = 200, siteEnv } = {}) {
  const pending = [];
  const page = new Response('<html></html>', { status, headers: { 'X-Test': 'kept' } });
  const response = await onRequest({
    request: new Request(url, { method, headers: { ...(ua ? { 'user-agent': ua } : {}), ...headers } }),
    env: siteEnv || env(db),
    next: async () => page,
    waitUntil: (promise) => pending.push(promise),
  });
  await Promise.all(pending);
  return { response, page, db };
}

describe('identifyBot', () => {
  const name = (ua) => identifyBot(new Headers({ 'user-agent': ua }))?.name ?? null;
  it('names AI agents and tells live fetches from indexing and training', () => {
    expect(identifyBot(new Headers({ 'user-agent': UA.chatgptUser }))).toEqual({ name: 'ChatGPT-User', operator: 'OpenAI', purpose: 'user' });
    expect(name(UA.gptbot)).toBe('GPTBot');
    expect(name(UA.claudeSearch)).toBe('Claude-SearchBot');
    expect(name(UA.claudeBot)).toBe('ClaudeBot');
    expect(name('Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)')).toBe('OAI-SearchBot');
    expect(name('Mozilla/5.0 (compatible; Perplexity-User/1.0)')).toBe('Perplexity-User');
    expect(name(UA.googlebot)).toBe('Googlebot');
    expect(name('Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)')).toBe('bingbot');
  });
  it('ignores browsers, scripts and unknown clients', () => {
    expect(name(UA.chrome)).toBeNull();
    expect(name('curl/8.7.1')).toBeNull();
    expect(identifyBot(new Headers())).toBeNull();
  });
  it('recognizes a signed ChatGPT agent browsing with a Chrome user agent', () => {
    expect(identifyBot(new Headers({ 'user-agent': UA.chrome, 'signature-agent': '"https://chatgpt.com"' }))?.name).toBe('ChatGPT-Agent');
  });
});

describe('pathKind', () => {
  it('sorts requests into pages and agent files', () => {
    expect(pathKind('/')).toBe('page');
    expect(pathKind('/houston')).toBe('page');
    expect(pathKind('/about.html')).toBe('page');
    expect(pathKind('/llms.txt')).toBe('llms');
    expect(pathKind('/llms-full.txt')).toBe('llms');
    expect(pathKind('/pricing.md')).toBe('markdown');
    expect(pathKind('/robots.txt')).toBe('robots');
    expect(pathKind('/sitemap.xml')).toBe('sitemap');
    expect(pathKind('/license.xml')).toBe('file');
  });
});

describe('buildVisitRow', () => {
  const row = (url, ua = UA.chatgptUser, extra = {}) => buildVisitRow({
    request: new Request(url, { headers: { 'user-agent': ua }, ...extra }),
    response: new Response('', { status: 200 }),
    env: { PUBLIC_SITE_ORIGIN: 'https://www.timemission.com' },
    now: new Date('2026-12-18T15:04:05.000Z'),
  });
  it('keeps the bot, path and status but not the query string', () => {
    expect(row('https://www.timemission.com/houston/?utm_source=x')).toEqual({
      day: '2026-12-18', at: '2026-12-18T15:04:05.000Z', bot: 'ChatGPT-User', operator: 'OpenAI', purpose: 'user',
      path: '/houston', kind: 'page', status: 200,
    });
  });
  it('counts the bare domain as the live site', () => {
    expect(row('https://timemission.com/')?.path).toBe('/');
  });
  it('skips preview hosts, other methods, API calls and the search endpoint', () => {
    expect(row('https://abc123.time-mission-website.pages.dev/houston')).toBeNull();
    expect(row('https://www.timemission.com/houston', UA.chatgptUser, { method: 'POST' })).toBeNull();
    expect(row('https://www.timemission.com/api/venue-rating')).toBeNull();
    expect(row('https://www.timemission.com/.well-known/search?q=x')).toBeNull();
    expect(row('https://www.timemission.com/houston', UA.chrome)).toBeNull();
  });
});

describe('writeVisitRow', () => {
  const sample = { day: '2026-12-18', at: '2026-12-18T15:04:05.000Z', bot: 'GPTBot', operator: 'OpenAI', purpose: 'training', path: '/', kind: 'page', status: 200 };
  it('adds one hit to the day count', async () => {
    const db = fakeDb();
    await writeVisitRow(db, sample, { random: () => 1 });
    expect(db.batches).toHaveLength(1);
    const [insert] = db.batches[0];
    expect(insert.sql).toMatch(/ON CONFLICT \(day, bot, path, status\) DO UPDATE SET hits = hits \+ 1/);
    expect(insert.args).toEqual(['2026-12-18', 'GPTBot', 'OpenAI', 'training', '/', 'page', 200, sample.at, sample.at]);
  });
  it('now and then deletes rows older than 180 days', async () => {
    const db = fakeDb();
    await writeVisitRow(db, sample, { random: () => 0 });
    expect(db.batches[0][1].args).toEqual(['2026-06-21']);
  });
});

describe('middleware', () => {
  it('returns the page response untouched and logs an AI agent visit', async () => {
    const { response, page, db } = await visit('https://www.timemission.com/philadelphia', { ua: UA.chatgptUser });
    expect(response).toBe(page);
    expect(response.headers.get('X-Test')).toBe('kept');
    expect(db.batches).toHaveLength(1);
    expect(db.batches[0][0].args.slice(0, 7)).toEqual([expect.any(String), 'ChatGPT-User', 'OpenAI', 'user', '/philadelphia', 'page', 200]);
  });
  it('records redirects and missing pages with their status', async () => {
    const { db } = await visit('https://www.timemission.com/old-page', { ua: UA.gptbot, status: 404 });
    expect(db.batches[0][0].args[6]).toBe(404);
  });
  it('does not log people', async () => {
    const { response, page, db } = await visit('https://www.timemission.com/philadelphia', { ua: UA.chrome });
    expect(response).toBe(page);
    expect(db.batches).toHaveLength(0);
  });
  it('still serves the page when the log table is missing', async () => {
    const { response, page } = await visit('https://www.timemission.com/', { ua: UA.gptbot, db: fakeDb({ fail: true }) });
    expect(response).toBe(page);
  });
  it('still serves the page without a database binding', async () => {
    const { response, page } = await visit('https://www.timemission.com/', { ua: UA.gptbot, siteEnv: { PUBLIC_SITE_ORIGIN: 'https://www.timemission.com' } });
    expect(response).toBe(page);
  });
  it('logs nothing when the site origin is not configured', async () => {
    const db = fakeDb();
    await visit('https://www.timemission.com/', { ua: UA.gptbot, siteEnv: { FORM_SUBMISSIONS_DB: db } });
    expect(db.batches).toHaveLength(0);
  });
});

describe('logAgentVisit', () => {
  it('does nothing without waitUntil', () => {
    const db = fakeDb();
    logAgentVisit({ request: new Request('https://www.timemission.com/', { headers: { 'user-agent': UA.gptbot } }), env: env(db) }, new Response(''));
    expect(db.batches).toHaveLength(0);
  });
});

describe('visit report', async () => {
  const { summarizeVisits, htmlReport, summarize } = await import('../scripts/report-agent-search.mjs');
  const rows = [
    { site: 'US', day: '2026-12-18', bot: 'ChatGPT-User', operator: 'OpenAI', purpose: 'user', path: '/houston', kind: 'page', status: 200, hits: 5 },
    { site: 'US', day: '2026-12-18', bot: 'Claude-User', operator: 'Anthropic', purpose: 'user', path: '/houston', kind: 'page', status: 200, hits: 2 },
    { site: 'EU', day: '2026-12-17', bot: 'GPTBot', operator: 'OpenAI', purpose: 'training', path: '/llms.txt', kind: 'llms', status: 200, hits: 3 },
    { site: 'US', day: '2026-12-18', bot: 'GPTBot', operator: 'OpenAI', purpose: 'training', path: '/old', kind: 'page', status: 404, hits: 1 },
    { site: 'US', day: '2026-12-18', bot: 'Googlebot', operator: 'Google', purpose: 'search', path: '/', kind: 'page', status: 200, hits: 40 },
  ];
  const v = summarizeVisits(rows, { days: 2, today: '2026-12-18' });

  it('separates AI agents from search engines', () => {
    expect(v.total).toBe(51);
    expect(v.aiTotal).toBe(11);
    expect(v.bySite).toEqual({ US: 8, EU: 3 });
    expect(v.byPurpose.map((p) => [p.purpose, p.hits])).toEqual([['user', 7], ['ai-search', 0], ['training', 4], ['search', 40]]);
    expect(v.perDay).toEqual([{ day: '2026-12-17', US: 0, EU: 3 }, { day: '2026-12-18', US: 8, EU: 0 }]);
  });
  it('lists pages fetched for people, AI files and errors', () => {
    expect(v.userPages).toEqual([{ site: 'US', path: '/houston', hits: 7, bots: ['ChatGPT-User', 'Claude-User'], pages: 1 }]);
    expect(v.agentFiles.map((f) => f.path)).toEqual(['/llms.txt']);
    expect(v.errors).toEqual([{ site: 'US', path: '/old', status: 404, hits: 1, bots: ['GPTBot'], pages: 1 }]);
    expect(v.byBot[0]).toMatchObject({ bot: 'Googlebot', hits: 40, US: 40, EU: 0 });
  });
  it('renders the visits in the HTML report, or says the table is missing', () => {
    const s = summarize([], { days: 2, today: '2026-12-18' });
    const html = htmlReport(s, '2026-12-18T00:00:00.000Z', v);
    expect(html).toContain('Pages AI assistants fetched for people');
    expect(html).toContain('<code>/houston</code>');
    expect(htmlReport(s, '2026-12-18T00:00:00.000Z', null)).toContain('the visit log table does not exist yet');
  });
});
