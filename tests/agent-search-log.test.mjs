import { describe, expect, it } from 'vitest';

import { buildIndexDocument } from '../functions/_shared/agent-search.mjs';
import { EMBEDDING_DIMS, hybridSearch, quantizeVectors } from '../functions/_shared/agent-search-semantic.mjs';
import { buildLogRow, classifyAgent, redactQuery, writeLogRow } from '../functions/_shared/agent-search-log.mjs';
import { onRequest } from '../functions/.well-known/search.js';

const index = buildIndexDocument({
  origin: 'https://www.timemission.com',
  generatedAt: '2026-12-02T00:00:00.000Z',
  passages: [
    { path: '/groups/birthdays', lang: 'en', title: 'Birthday Parties', heading: 'Birthday Parties', text: 'Host a birthday party with interactive missions.' },
    { path: '/faq', lang: 'en', title: 'FAQ', heading: 'What should I wear?', text: 'Wear comfortable clothing and closed-toe shoes.' },
  ],
});

// A D1 stand-in that records each batch of statements.
function fakeDb() {
  const batches = [];
  return {
    batches,
    prepare(sql) {
      return { bind: (...args) => ({ sql, args }) };
    },
    async batch(statements) { batches.push(statements); },
  };
}

async function search(url, { headers = {}, method = 'GET', db = fakeDb() } = {}) {
  const pending = [];
  const request = new Request(url, { method, headers });
  const fetchAsset = async () => new Response(JSON.stringify(index), { headers: { 'Content-Type': 'application/json' } });
  const response = await onRequest({
    request,
    env: { ASSETS: { fetch: fetchAsset }, FORM_SUBMISSIONS_DB: db },
    waitUntil: (promise) => pending.push(promise),
  });
  await Promise.all(pending);
  return { response, db };
}

describe('agent search log', () => {
  it('names agents from the user agent', () => {
    expect(classifyAgent('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot')).toBe('chatgpt');
    expect(classifyAgent('Mozilla/5.0 (compatible; Claude-User/1.0; +Claude-User@anthropic.com)')).toBe('claude');
    expect(classifyAgent('Mozilla/5.0 (compatible; PerplexityBot/1.0)')).toBe('perplexity');
    expect(classifyAgent('TimeMissionMonitor/1.0')).toBe('time-mission-monitor');
    expect(classifyAgent('curl/8.7.1')).toBe('script');
    expect(classifyAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15')).toBe('browser');
    expect(classifyAgent('')).toBe('none');
  });

  it('removes email addresses and phone numbers from the query', () => {
    expect(redactQuery('book for jane@example.com call +1 (555) 123-4567 for 12 kids')).toBe('book for [email] call [number] for 12 kids');
  });

  it('records the search after answering, without the raw user agent', async () => {
    const { response, db } = await search('https://www.timemission.com/.well-known/search?q=birthday%20party', {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)' },
    });
    expect(response.status).toBe(200);
    expect(db.batches).toHaveLength(1);
    const [insert] = db.batches[0];
    expect(insert.sql).toContain('INSERT INTO agent_search_log');
    const [, , agent, method, query, lang, resultCount, topPath, keywordMatches, bestSimilarity] = insert.args;
    expect({ agent, method, query, lang, topPath, bestSimilarity }).toEqual({
      agent: 'perplexity', method: 'GET', query: 'birthday party', lang: '', topPath: '/groups/birthdays', bestSimilarity: null,
    });
    expect(resultCount).toBeGreaterThan(0);
    expect(keywordMatches).toBeGreaterThan(0);
    expect(insert.args.join(' ')).not.toContain('perplexity.ai');
  });

  it('does not log HEAD requests or rejected queries', async () => {
    const head = await search('https://www.timemission.com/.well-known/search?q=faq', { method: 'HEAD' });
    expect(head.db.batches).toHaveLength(0);
    const empty = await search('https://www.timemission.com/.well-known/search?q=');
    expect(empty.response.status).toBe(400);
    expect(empty.db.batches).toHaveLength(0);
  });

  it('still answers when the log write fails', async () => {
    const db = { prepare: () => ({ bind: () => ({}) }), batch: async () => { throw new Error('no such table'); } };
    const { response } = await search('https://www.timemission.com/.well-known/search?q=faq', { db });
    expect(response.status).toBe(200);
  });

  it('deletes rows past the retention window now and then', async () => {
    const db = fakeDb();
    const row = buildLogRow({
      request: new Request('https://x/.well-known/search', { headers: { 'User-Agent': 'curl/8' } }),
      query: 'faq', lang: '', results: [], diagnostics: {}, now: new Date('2026-12-02T10:00:00Z'),
    });
    await writeLogRow(db, row, { random: () => 0 });
    expect(db.batches[0][1].sql).toContain('DELETE FROM agent_search_log');
    expect(db.batches[0][1].args).toEqual(['2026-06-05']);
    await writeLogRow(db, row, { random: () => 0.5 });
    expect(db.batches[1]).toHaveLength(1);
  });

  it('reports keyword matches and the best semantic similarity', () => {
    const axis = (i) => Array.from({ length: EMBEDDING_DIMS }, (_, d) => (d === i ? 1 : 0));
    const vectors = quantizeVectors(index.passages.map((_, i) => axis(i)));
    const diagnostics = {};
    hybridSearch(index, 'what to wear', { vectors, queryVector: axis(1), diagnostics });
    expect(diagnostics.keywordMatches).toBeGreaterThan(0);
    expect(diagnostics.bestSimilarity).toBeCloseTo(1, 1);
  });
});

describe('agent search report', async () => {
  const { summarize, htmlReport, isWeak, isUnfilledTemplate } = await import('../scripts/report-agent-search.mjs');
  const rows = [
    { site: 'US', day: '2026-12-01', agent: 'chatgpt', query: 'Birthday party', result_count: 5, top_path: '/groups/birthdays', keyword_matches: 4, best_similarity: 0.71 },
    { site: 'US', day: '2026-12-02', agent: 'perplexity', query: 'birthday party', result_count: 5, top_path: '/groups/birthdays', keyword_matches: 4, best_similarity: 0.7 },
    { site: 'EU', day: '2026-12-02', agent: 'claude', query: 'is there parking for buses', result_count: 2, top_path: '/antwerp', keyword_matches: 0, best_similarity: 0.46 },
    { site: 'EU', day: '2026-12-02', agent: 'time-mission-monitor', query: 'birthday party', result_count: 5, top_path: '/groups/birthdays', keyword_matches: 4, best_similarity: 0.7 },
  ];

  it('leaves out our own checks and groups repeated questions', () => {
    const s = summarize(rows, { days: 2, today: '2026-12-02' });
    expect(s.total).toBe(3);
    expect(s.ownChecks).toBe(1);
    expect(s.perDay).toEqual([{ day: '2026-12-01', US: 1, EU: 0 }, { day: '2026-12-02', US: 1, EU: 1 }]);
    expect(s.questions[0]).toMatchObject({ site: 'US', searches: 2, agents: ['chatgpt', 'perplexity'] });
    expect(s.weak.map((q) => q.query)).toEqual(['is there parking for buses']);
  });

  it('treats keyword-only answers with no matches as weak', () => {
    expect(isWeak({ result_count: 3, keyword_matches: 0, best_similarity: null })).toBe(true);
    expect(isWeak({ result_count: 3, keyword_matches: 2, best_similarity: null })).toBe(false);
  });

  it('escapes questions in the HTML page', () => {
    const s = summarize([{ ...rows[0], query: '<script>alert(1)</script>' }], { days: 1, today: '2026-12-01' });
    const html = htmlReport(s, '2026-12-02T00:00:00Z');
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;script&gt;');
  });

  it('counts unfilled address templates apart from questions', () => {
    expect(isUnfilledTemplate('{query}')).toBe(true);
    expect(isUnfilledTemplate(' {q} ')).toBe(true);
    expect(isUnfilledTemplate('what is {query}')).toBe(false);
    const template = { site: 'US', day: '2026-12-02', agent: 'browser', query: '{query}', result_count: 3, top_path: '/terms', keyword_matches: 0, best_similarity: 0.46 };
    const s = summarize([...rows, template], { days: 2, today: '2026-12-02' });
    expect(s.total).toBe(3);
    expect(s.unfilledTemplates).toBe(1);
    expect(s.questions.some((q) => q.query === '{query}')).toBe(false);
    expect(s.weak.some((q) => q.query === '{query}')).toBe(false);
  });
});
