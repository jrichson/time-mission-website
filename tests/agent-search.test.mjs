import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  buildIndexDocument,
  formatResultsMarkdown,
  searchIndex,
  tokenize,
} from '../functions/_shared/agent-search.mjs';
import {
  AGENT_SEARCH_VECTORS_PATH,
  EMBEDDING_DIMS,
  fuseRankings,
  hybridSearch,
  quantizeVectors,
  semanticRanking,
} from '../functions/_shared/agent-search-semantic.mjs';
import { onRequest } from '../functions/.well-known/search.js';
import { collectPassages } from '../scripts/build-agent-search-index.mjs';

const ORIGIN = 'https://www.timemission.com';

const index = buildIndexDocument({
  origin: ORIGIN,
  generatedAt: '2026-11-30T00:00:00.000Z',
  passages: [
    { path: '/groups/birthdays', lang: 'en', title: 'Birthday Parties | Time Mission', heading: 'Birthday Parties', text: 'Host a birthday party with 25+ interactive missions and party room upgrades.' },
    { path: '/faq', lang: 'en', title: 'FAQ | Time Mission', heading: 'What should I wear?', text: 'Wear comfortable clothing and closed-toe shoes.' },
    { path: '/nl/faq', lang: 'nl', title: 'FAQ | Time Mission', heading: 'Wat moet ik dragen?', text: 'Wear comfortable clothing and closed-toe shoes.' },
    { path: '/pricing.md', lang: 'en', title: 'Pricing', heading: 'Ticket pricing', text: 'Ticket pricing varies by location, date, and session length.' },
    { path: '/dallas', lang: 'en', title: 'Dallas', heading: 'Time Mission Dallas: address, phone and opening hours', text: 'Address: 123 Main St, Dallas, TX. Opening hours: Monday 12:00–22:00.' },
    { path: '/nl/groups/birthdays', lang: 'nl', title: 'Verjaardagsfeestjes | Time Mission', heading: 'Verjaardagsfeestjes', text: 'Vier je verjaardag bij Time Mission met een partyruimte als upgrade.' },
    { path: '/nl/groups', lang: 'nl', title: 'Groepen | Time Mission', heading: 'Eindejaarsfeest', text: 'Een privé feest voor het hele team, met missies en scores.' },
    { path: '/fr/groups', lang: 'fr', title: 'Groupes | Time Mission', heading: 'Salles privées', text: 'Réservez une salle privée pour votre groupe.' },
    { path: '/eindhoven', lang: 'en', title: 'Eindhoven | Time Mission', heading: 'Time Mission Eindhoven', text: 'Time Mission Eindhoven is now open at Hermanus Boexstraat 4.' },
  ],
});

// Synthetic embeddings: passage i points along axis i, so a query vector along
// axis i means "passage i" without any shared words.
const axis = (i, extra = {}) => Array.from({ length: EMBEDDING_DIMS }, (_, d) => (d === i ? 1 : extra[d] || 0));
const vectors = quantizeVectors(index.passages.map((_, i) => axis(i)));
const semanticIndex = {
  ...index,
  semantic: { model: '@cf/baai/bge-m3', dims: EMBEDDING_DIMS, count: index.passages.length, path: AGENT_SEARCH_VECTORS_PATH, sha256: 'test' },
};
const DALLAS = index.passages.findIndex((p) => p.path === '/dallas');

function call(url, init = {}, { ai = null, idx = index, assets = null } = {}) {
  const request = new Request(url, init);
  const fetchAsset = assets || (async (req) => (new URL(req.url).pathname === AGENT_SEARCH_VECTORS_PATH
    ? new Response(vectors)
    : new Response(JSON.stringify(idx), { headers: { 'Content-Type': 'application/json' } })));
  return onRequest({ request, env: { ASSETS: { fetch: fetchAsset }, ...(ai ? { AI: ai } : {}) } });
}

describe('agent search ranking', () => {
  it('folds plurals and drops stopwords', () => {
    expect(tokenize('What are the Birthdays parties?')).toEqual(tokenize('birthday party'));
    expect(tokenize('What are the')).toEqual([]);
  });

  it('folds word forms in the EU languages the same way', () => {
    expect(tokenize('excursiones escolares')).toEqual(tokenize('excursión escolar'));
    expect(tokenize('verjaardagen')).toEqual(tokenize('verjaardag'));
    expect(tokenize('feestje')).toEqual(tokenize('feest'));
    expect(tokenize('reizen')).toEqual(tokenize('reis'));
    expect(tokenize('privées')).toEqual(tokenize('privé'));
  });

  it('matches Dutch compounds in both directions', () => {
    // Query compound, separate words in the content.
    expect(searchIndex(index, 'verjaardagsfeest')[0].path).toBe('/nl/groups/birthdays');
    // Query part, compound in the content.
    expect(searchIndex(index, 'feestjes').map((r) => r.path)).toContain('/nl/groups/birthdays');
  });

  it('corrects small typos against the site vocabulary', () => {
    expect(searchIndex(index, 'birthdya')[0].path).toBe('/groups/birthdays');
    expect(searchIndex(index, 'eindhovn')[0].path).toBe('/eindhoven');
  });

  it('prefers pages in the language the query is written in', () => {
    expect(searchIndex(index, 'privéfeest')[0].lang).toBe('nl');
  });

  it('bounds the work a long nonsense query can cause', () => {
    const query = Array.from({ length: 200 }, (_, i) => `zzq${i}x`).join(' ');
    expect(searchIndex(index, query)).toEqual([]);
  });

  it('ranks the matching page first with a normalized score', () => {
    const [top] = searchIndex(index, 'birthday party');
    expect(top.path).toBe('/groups/birthdays');
    expect(top.score).toBe(1);
    expect(top.url).toBe(`${ORIGIN}/groups/birthdays`);
  });

  it('maps everyday words onto site vocabulary', () => {
    expect(searchIndex(index, 'how much does it cost')[0].path).toBe('/pricing.md');
    expect(searchIndex(index, 'dallas hours')[0].path).toBe('/dallas');
  });

  it('shows a passage repeated across locales once, and filters by lang', () => {
    const paths = searchIndex(index, 'closed-toe shoes').map((r) => r.path);
    expect(paths).toEqual(['/faq']);
    expect(searchIndex(index, 'closed-toe shoes', { lang: 'nl' }).map((r) => r.path)).toEqual(['/nl/faq']);
  });

  it('returns nothing for stopword-only queries', () => {
    expect(searchIndex(index, 'what is the')).toEqual([]);
  });

  it('formats Markdown results with path, score and source', () => {
    const md = formatResultsMarkdown('wear', searchIndex(index, 'wear'));
    expect(md).toContain('# Search results for "wear"');
    expect(md).toContain('## /faq');
    expect(md).toContain('score: 1.000');
    expect(md).toContain(`url: ${ORIGIN}/faq`);
  });
});

describe('agent search semantic ranking', () => {
  it('ranks passages by cosine similarity and drops weak matches', () => {
    const ranked = semanticRanking(axis(DALLAS, { [DALLAS + 1]: 0.3 }), vectors, { minSimilarity: 0.2 });
    expect(ranked[0][0]).toBe(DALLAS);
    expect(ranked[0][1]).toBeGreaterThan(0.9);
    expect(ranked.map(([row]) => row)).toEqual([DALLAS, DALLAS + 1]);
  });

  it('fuses rankings so passages both agree on rise to the top', () => {
    const fused = fuseRankings([1, 2, 3], [3, 4, 1]).map(([i]) => i);
    expect(fused.slice(0, 2).sort()).toEqual([1, 3]);
    expect(fused).toContain(4);
  });

  it('finds a passage on meaning alone when no words match', () => {
    expect(searchIndex(index, 'where is the venue in texas')).toEqual([]);
    const [top] = hybridSearch(index, 'where is the venue in texas', { vectors, queryVector: axis(DALLAS) });
    expect(top.path).toBe('/dallas');
  });

  it('keeps keyword results when there is no query vector', () => {
    expect(hybridSearch(index, 'birthday party', { vectors, queryVector: null })).toEqual(searchIndex(index, 'birthday party'));
  });
});

describe('agent search index builder', () => {
  function distWith(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-search-'));
    for (const [rel, body] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), body);
    }
    return dir;
  }

  it('indexes FAQ accordions as question-and-answer passages and localizes venue details', () => {
    const venue = {
      '@context': 'https://schema.org', '@type': 'EntertainmentBusiness', name: 'Time Mission Antwerp',
      address: { '@type': 'PostalAddress', streetAddress: 'Teststraat 1', postalCode: '2000', addressLocality: 'Antwerp', addressCountry: 'BE' },
      openingHoursSpecification: [{ dayOfWeek: 'https://schema.org/Monday', opens: '12:00', closes: '22:00' }],
    };
    const dir = distWith({
      'sitemap.xml': '<urlset><url><loc>https://www.timemission.eu/nl/antwerp</loc></url></urlset>',
      'nl/antwerp.html': `<!doctype html><html lang="nl"><head><title>Antwerpen | Time Mission</title>
        <script type="application/ld+json">${JSON.stringify(venue)}</script></head><body><main>
        <h2>Veelgestelde vragen</h2>
        <div class="faq-item"><button class="faq-question"><span>Is het toegankelijk voor rolstoelen?</span><svg></svg></button>
        <div class="faq-answer"><div class="faq-answer-content">Ja, alle missies zijn rolstoeltoegankelijk.</div></div></div>
        <div class="mini-faq-item"><button class="mini-faq-q"><span>Hoe lang duurt een sessie?</span></button>
        <div class="mini-faq-a"><p>Je kiest 60, 90 of 120 minuten.</p></div></div>
        </main></body></html>`,
    });
    const { passages } = collectPassages(dir);
    const byHeading = Object.fromEntries(passages.map((p) => [p.heading, p.text]));
    expect(byHeading['Is het toegankelijk voor rolstoelen?']).toBe('Ja, alle missies zijn rolstoeltoegankelijk.');
    expect(byHeading['Hoe lang duurt een sessie?']).toBe('Je kiest 60, 90 of 120 minuten.');
    const venuePassage = passages.find((p) => p.heading.startsWith('Time Mission Antwerp:'));
    expect(venuePassage.heading).toBe('Time Mission Antwerp: adres, telefoon en openingstijden');
    expect(venuePassage.text).toContain('Adres: Teststraat 1, 2000 Antwerp, BE.');
    expect(venuePassage.text).toContain('maandag 12:00–22:00');
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('/.well-known/search function', () => {
  it('answers GET with Markdown', async () => {
    const response = await call(`${ORIGIN}/.well-known/search?q=birthday`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(await response.text()).toContain('## /groups/birthdays');
  });

  it('answers the QUERY method with a JSON or plain-text body', async () => {
    const json = await call(`${ORIGIN}/.well-known/search`, {
      method: 'QUERY', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: 'wear', limit: 1 }),
    });
    expect(json.status).toBe(200);
    expect((await json.text()).match(/^## /gm)).toHaveLength(1);
    const text = await call(`${ORIGIN}/.well-known/search`, { method: 'QUERY', body: 'birthday' });
    expect(await text.text()).toContain('/groups/birthdays');
  });

  it('explains usage when q is missing and rejects other methods', async () => {
    const missing = await call(`${ORIGIN}/.well-known/search`);
    expect(missing.status).toBe(400);
    expect(await missing.text()).toContain('?q={query}');
    const post = await call(`${ORIGIN}/.well-known/search?q=x`, { method: 'POST', body: 'x' });
    expect(post.status).toBe(405);
    expect(post.headers.get('allow')).toContain('QUERY');
  });

  it('rejects oversized queries and bodies', async () => {
    expect((await call(`${ORIGIN}/.well-known/search?q=${'a'.repeat(600)}`)).status).toBe(400);
    const big = await call(`${ORIGIN}/.well-known/search`, { method: 'QUERY', body: 'a'.repeat(5000) });
    expect(big.status).toBe(400);
  });

  it('uses Workers AI and the deployed vectors for semantic matches', async () => {
    const ai = { run: async (model, { text }) => ({ shape: [1, EMBEDDING_DIMS], data: text.map(() => axis(DALLAS)) }) };
    const response = await call(`https://semantic-1.example/.well-known/search?q=${encodeURIComponent('venue in texas')}`, {}, { ai, idx: semanticIndex });
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('## /dallas');
  });

  it('falls back to keyword results when Workers AI fails or the vectors are missing', async () => {
    const failing = { run: async () => { throw new Error('AI unavailable'); } };
    const viaAi = await call('https://semantic-2.example/.well-known/search?q=birthday', {}, { ai: failing, idx: semanticIndex });
    expect(viaAi.status).toBe(200);
    expect(await viaAi.text()).toContain('## /groups/birthdays');
    const noVectors = await call('https://semantic-3.example/.well-known/search?q=birthday', {}, {
      ai: failing,
      idx: semanticIndex,
      assets: async (req) => (new URL(req.url).pathname === AGENT_SEARCH_VECTORS_PATH
        ? new Response('missing', { status: 404 })
        : new Response(JSON.stringify(semanticIndex))),
    });
    expect(noVectors.status).toBe(200);
    expect(await noVectors.text()).toContain('## /groups/birthdays');
  });

  it('returns 503 when the index cannot be loaded', async () => {
    const response = await onRequest({
      request: new Request('https://other.example/.well-known/search?q=x'),
      env: { ASSETS: { fetch: async () => new Response('nope', { status: 404 }) } },
    });
    expect(response.status).toBe(503);
  });
});
