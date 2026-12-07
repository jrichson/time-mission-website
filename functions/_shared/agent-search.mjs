// Site search for AI agents, shared by the build step that writes the index
// (scripts/build-agent-search-index.mjs) and the Pages Function that answers
// queries (functions/.well-known/search.js). Both sides must tokenize the same
// way, so the tokenizer lives here only.
//
// The endpoint mirrors Cloudflare's "Search for Agents" contract: discovery via
// <meta name="agent:*"> tags, GET /.well-known/search?q=… (or the QUERY method),
// and ranked Markdown passages as the response. It retrieves; it never generates.

export const AGENT_SEARCH_PATH = '/.well-known/search';
export const AGENT_SEARCH_INDEX_PATH = '/data/agent-search-index.json';
export const AGENT_SEARCH_INDEX_VERSION = 2;
export const DEFAULT_RESULT_LIMIT = 5;
export const MAX_RESULT_LIMIT = 10;
export const MAX_QUERY_LENGTH = 500;
const MAX_PASSAGES_PER_PAGE = 2;

const BM25_K1 = 1.2;
const BM25_B = 0.75;

// Short, language-neutral-ish stopword list (English plus the most common
// Dutch/French/Spanish function words, since the EU site serves those locales).
const STOPWORDS = new Set(`
a an and are as at be but by can could do does for from get have how i if in is it its me my need of on or our should so than that the their them then there these they this to us was we were what when where which who why will with would you your
de het een en van in is op te dat die voor met zijn er niet aan ook als bij of om wat je jij ik kan kun moet mijn hoe welke
le la les un une des et du au aux en est pour que qui dans sur pas par avec ce il elle nous vous d l qu est-ce
el los las una unos y del al es para que con por se su sus como cual
`.split(/\s+/).filter(Boolean));

export function tokenize(text) {
  const tokens = [];
  for (const raw of words(text)) {
    if (STOPWORDS.has(raw)) continue;
    tokens.push(stem(raw));
  }
  return tokens;
}

function words(text) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

// Words visitors use that the site phrases differently, in every site
// language. Keys and values go through stem() below, so write them as plain
// words. Expanded terms score at half weight so a literal match still wins.
const RAW_EXPANSIONS = {
  cost: ['price', 'pricing', 'ticket'],
  much: ['price', 'pricing'],
  price: ['pricing', 'ticket'],
  expensive: ['price', 'pricing'],
  hour: ['open'],
  open: ['hour'],
  wear: ['dress', 'clothes', 'clothing', 'shoes'],
  old: ['age'],
  age: ['old'],
  kid: ['child', 'children'],
  child: ['kid'],
  wheelchair: ['accessible', 'accessibility', 'mobility'],
  address: ['directions', 'parking'],
  located: ['address', 'location'],
  party: ['birthday', 'event'],
  team: ['corporate', 'group'],
  book: ['booking', 'reserve', 'ticket'],
  // Dutch
  kost: ['prijs', 'prijzen', 'tarief'],
  kosten: ['prijs', 'prijzen', 'tarief'],
  prijs: ['tarief', 'ticket'],
  openingstijden: ['openingsuren'],
  openingsuren: ['openingstijden'],
  oud: ['leeftijd'],
  leeftijd: ['oud'],
  feest: ['verjaardag', 'evenement'],
  uitje: ['groep', 'evenement', 'bedrijf'],
  aantrekken: ['kleding', 'schoenen', 'dragen'],
  kinderfeestje: ['verjaardag', 'verjaardagsfeest'],
  bedrijfsuitje: ['teamuitje', 'bedrijfsevenement', 'teambuilding'],
  teamuitje: ['bedrijfsuitje', 'teambuilding'],
  schoolreisje: ['schooluitje', 'schoolgroep'],
  privefeest: ['besloten', 'evenement'],
  // French
  combien: ['prix', 'tarif'],
  prix: ['tarif', 'billet'],
  horaire: ['ouverture', 'heure'],
  fete: ['anniversaire', 'evenement'],
  porter: ['tenue', 'vetements', 'chaussures'],
  // Spanish
  cuanto: ['precio', 'tarifa'],
  precio: ['tarifa', 'entrada'],
  horario: ['abierto', 'hora'],
  fiesta: ['cumpleanos', 'evento'],
  ropa: ['vestir', 'zapatos'],
};
const EXPANSIONS = new Map(Object.entries(RAW_EXPANSIONS).map(([word, extras]) => [
  stem(word),
  [...new Set(extras.map((extra) => stem(extra)))].filter((extra) => extra !== stem(word)),
]));

// Light suffix folding shared by every site language. It is not a real
// stemmer; it only has to fold the same word the same way at build time and at
// query time: birthdays/birthday, parties/party, excursiones/excursión,
// escolares/escolar, verjaardagen/verjaardag, feestje/feest, reizen/reis.
function stem(token) {
  let w = token;
  if (w.length <= 3 || /^\d+$/.test(w)) return w;
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}i`;
  if (w.endsWith('s') && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  if (w.length > 4 && w.endsWith('je')) w = w.slice(0, -2); // Dutch diminutive
  if (w.length > 5 && w.endsWith('en')) { // Dutch plural
    w = w.slice(0, -2);
    if (w.endsWith('z')) w = `${w.slice(0, -1)}s`;
  }
  if (w.length > 4 && w.endsWith('y')) return `${w.slice(0, -1)}i`;
  while (w.length > 4 && w.endsWith('e')) w = w.slice(0, -1); // privé, privée
  return w;
}

// Splits a (stemmed) compound such as verjaardagsfeest or bedrijfsuitje into
// parts that exist in the vocabulary, allowing the Dutch linking "s". Prefers
// the longest first part. Returns null when no split is found.
function splitCompound(term, has, depth = 0) {
  for (let i = term.length - 3; i >= 4; i -= 1) {
    const right = stem(term.slice(i));
    if (right.length < 3) continue;
    const raw = term.slice(0, i);
    const candidates = [stem(raw), raw];
    if (raw.length > 4 && raw.endsWith('s')) candidates.push(stem(raw.slice(0, -1))); // Dutch linking s
    const left = candidates.find(has);
    if (!left) continue;
    if (has(right)) return [left, right];
    if (depth === 0 && right.length >= 6) {
      const rest = splitCompound(right, has, 1);
      if (rest) return [left, ...rest];
    }
  }
  return null;
}

const COMPOUND_LANGS = /^(nl|de)/i;
const MIN_COMPOUND_LENGTH = 7;

// Optimal string alignment distance (edits incl. one transposition), capped.
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      row.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}

// The most common vocabulary term within one edit (two for long words) that
// starts with the same letter, for typos such as "eindhovn" or "birthdya".
function nearestTerm(term, postings) {
  if (term.length < 4 || /^\d+$/.test(term)) return null;
  const max = term.length >= 8 ? 2 : 1;
  let best = null;
  let bestDistance = max + 1;
  let bestDf = 0;
  for (const candidate in postings) {
    if (candidate[0] !== term[0] || Math.abs(candidate.length - term.length) > max) continue;
    const distance = editDistance(term, candidate, max);
    if (distance > max) continue;
    const df = postings[candidate].length;
    if (distance < bestDistance || (distance === bestDistance && df > bestDf)) {
      best = candidate;
      bestDistance = distance;
      bestDf = df;
    }
  }
  return best;
}

const baseLang = (lang) => String(lang || '').slice(0, 2).toLowerCase();

// Bounds per-query work: words beyond the first MAX_QUERY_WORDS are ignored,
// and only the first MAX_FUZZY_LOOKUPS unknown words get a typo scan.
const MAX_QUERY_WORDS = 24;
const MAX_FUZZY_LOOKUPS = 3;

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

// Literal and literal-like matches (a typo fix, the parts of an unknown
// compound) count toward covering a query word; synonyms only add score.
const COVERS = 0.7;

// Turns a query into one group per meaningful word. Each group maps index
// terms to weights: the word itself, its compound parts or nearest spelling
// when the index lacks it, and its synonyms. With no index, only the word and
// its synonyms are used.
export function queryGroups(query, index = null) {
  const postings = index?.postings || null;
  const has = postings ? (term) => hasOwn(postings, term) : () => true;
  const groups = [];
  const seen = new Set();
  let fuzzyLookups = 0;
  for (const raw of words(query)) {
    if (STOPWORDS.has(raw)) continue;
    if (groups.length >= MAX_QUERY_WORDS) break;
    const term = stem(raw);
    if (seen.has(term)) continue;
    seen.add(term);
    const variants = new Map();
    if (has(term)) {
      variants.set(term, 1);
      const parts = postings && term.length >= MIN_COMPOUND_LENGTH ? splitCompound(term, has) : null;
      for (const part of parts || []) variants.set(part, 0.5);
    } else {
      const parts = term.length >= 6 ? splitCompound(term, has) : null;
      if (parts) for (const part of parts) variants.set(part, 0.75);
      else if (postings && fuzzyLookups < MAX_FUZZY_LOOKUPS) {
        fuzzyLookups += 1;
        const near = nearestTerm(term, postings);
        if (near) variants.set(near, 0.8);
      }
    }
    for (const extra of EXPANSIONS.get(term) || []) {
      if (!variants.has(extra)) variants.set(extra, 0.5);
    }
    groups.push({ term, variants });
  }
  return groups;
}

// Kept for callers that only need the term weights.
export function queryWeights(query, index = null) {
  const weights = new Map();
  for (const group of queryGroups(query, index)) {
    for (const [term, weight] of group.variants) weights.set(term, Math.max(weights.get(term) || 0, weight));
  }
  return weights;
}

// Builds an inverted index so a query only touches the postings for its own
// terms: no tokenizing of site content and no per-passage maps to parse at
// request time (Workers Free allows 10 ms of CPU per request). Heading and
// page-title terms count extra because they say what a passage is about.
// Dutch compounds also index their parts, so "feest" finds "verjaardagsfeest".
// postings[term] is a flat [passageIndex, termFrequency, ...] array.
export function buildIndexDocument({ origin, passages, generatedAt }) {
  const termLists = passages.map((passage) => [
    ...tokenize(passage.text),
    ...repeat(tokenize(passage.heading), 3),
    ...repeat(tokenize(passage.title), 2),
  ]);
  const vocabulary = new Set(termLists.flat());
  const has = (term) => vocabulary.has(term);
  const splits = new Map();
  const partsOf = (term) => {
    if (!splits.has(term)) splits.set(term, term.length >= MIN_COMPOUND_LENGTH ? splitCompound(term, has) : null);
    return splits.get(term);
  };

  const postings = new Map();
  let totalLength = 0;
  const entries = passages.map((passage, i) => {
    const terms = termLists[i];
    if (COMPOUND_LANGS.test(passage.lang || '')) {
      for (const term of [...terms]) terms.push(...(partsOf(term) || []));
    }
    const tf = new Map();
    for (const term of terms) tf.set(term, (tf.get(term) || 0) + 1);
    for (const [term, freq] of tf) {
      if (!postings.has(term)) postings.set(term, []);
      postings.get(term).push(i, freq);
    }
    totalLength += terms.length;
    return {
      path: passage.path,
      lang: passage.lang,
      title: passage.title,
      heading: passage.heading,
      text: passage.text,
      len: terms.length,
    };
  });
  return {
    version: AGENT_SEARCH_INDEX_VERSION,
    origin,
    generatedAt,
    avgLen: entries.length ? totalLength / entries.length : 0,
    postings: Object.fromEntries(postings),
    passages: entries,
  };
}

function repeat(list, times) {
  const out = [];
  for (let i = 0; i < times; i += 1) out.push(...list);
  return out;
}

export function searchIndex(index, query, { limit = DEFAULT_RESULT_LIMIT, lang = '' } = {}) {
  const { ranked } = keywordRanking(index, query, { lang });
  return assembleResults(index, ranked, limit);
}

// Keyword (BM25) scores for every matching passage, best first, as
// [passageIndex, score] pairs, plus the language the query appears to be in.
export function keywordRanking(index, query, { lang = '' } = {}) {
  const empty = { ranked: [], preferredLang: '' };
  if (!index || !Array.isArray(index.passages) || !index.postings) return empty;
  const groups = queryGroups(query, index);
  if (!groups.length) return empty;
  const total = index.passages.length;
  const wantLang = String(lang || '').toLowerCase();
  const phrase = String(query || '').trim().toLowerCase();

  // One weight per index term (the highest any group gives it), and the
  // groups it covers.
  const terms = new Map();
  groups.forEach((group, g) => {
    for (const [term, weight] of group.variants) {
      const entry = terms.get(term) || { weight: 0, covers: [] };
      entry.weight = Math.max(entry.weight, weight);
      if (weight >= COVERS) entry.covers.push(g);
      terms.set(term, entry);
    }
  });

  const hits = new Map(); // passageIndex -> { score, covered: Set }
  const langWeight = new Map(); // language -> summed weight of the query terms its passages contain
  const seenLangTerm = new Set();
  for (const [term, { weight, covers }] of terms) {
    const list = hasOwn(index.postings, term) ? index.postings[term] : null;
    if (!Array.isArray(list) || !list.length) continue;
    const df = list.length / 2;
    const idf = Math.log(1 + (total - df + 0.5) / (df + 0.5));
    for (let j = 0; j < list.length; j += 2) {
      const i = list[j];
      const freq = list[j + 1];
      const passage = index.passages[i];
      if (!passage) continue;
      if (wantLang && !String(passage.lang || '').toLowerCase().startsWith(wantLang)) continue;
      const norm = 1 - BM25_B + BM25_B * (passage.len / (index.avgLen || 1));
      let hit = hits.get(i);
      if (!hit) {
        hit = { score: 0, covered: new Set() };
        hits.set(i, hit);
      }
      hit.score += weight * idf * ((freq * (BM25_K1 + 1)) / (freq + BM25_K1 * norm));
      for (const g of covers) hit.covered.add(g);
      if (!wantLang && covers.length) {
        const code = baseLang(passage.lang);
        if (!seenLangTerm.has(`${code}|${term}`)) {
          seenLangTerm.add(`${code}|${term}`);
          langWeight.set(code, (langWeight.get(code) || 0) + weight);
        }
      }
    }
  }

  // A page whose title names the query is usually the page being asked for.
  const titleScores = new Map();
  const titleCoverage = (passage) => {
    if (!titleScores.has(passage.path)) {
      const set = new Set(tokenize(passage.title));
      const named = groups.filter((group) => [...group.variants].some(([term, w]) => w >= COVERS && set.has(term))).length;
      titleScores.set(passage.path, named / groups.length);
    }
    return titleScores.get(passage.path);
  };

  // Without a lang parameter, prefer the language whose pages match the most
  // query words ("privéfeest" is Dutch, though "privé" is also French). On a
  // tie English, the sites' default language, wins; otherwise no preference.
  const bestWeight = Math.max(0, ...langWeight.values());
  const leaders = [...langWeight].filter(([, weight]) => weight === bestWeight).map(([code]) => code);
  const preferredLang = leaders.length === 1 ? leaders[0] : leaders.includes('en') ? 'en' : '';

  const scored = [];
  for (const [i, hit] of hits) {
    const passage = index.passages[i];
    // Reward passages that cover more of the question, and exact phrase hits.
    let score = hit.score * (0.5 + 0.5 * (hit.covered.size / groups.length));
    score *= 1 + 0.3 * titleCoverage(passage);
    if (preferredLang && baseLang(passage.lang) === preferredLang) score *= 1.6;
    if (phrase.length > 3 && `${passage.heading} ${passage.text}`.toLowerCase().includes(phrase)) score *= 1.25;
    scored.push([i, score]);
  }
  scored.sort((a, b) => b[1] - a[1] || index.passages[a[0]].path.localeCompare(index.passages[b[0]].path));
  return { ranked: scored, preferredLang };
}

// Turns a ranked [passageIndex, score] list into results: at most two passages
// per page, a passage repeated word for word (localized copies) shown once,
// and scores normalized so the top result is 1.
export function assembleResults(index, ranked, limit = DEFAULT_RESULT_LIMIT) {
  const perPage = new Map();
  const shownText = new Set();
  const results = [];
  for (const [i, score] of ranked) {
    const passage = index.passages[i];
    if (!passage || shownText.has(passage.text)) continue;
    const count = perPage.get(passage.path) || 0;
    if (count >= MAX_PASSAGES_PER_PAGE) continue;
    perPage.set(passage.path, count + 1);
    shownText.add(passage.text);
    results.push({ passage, score });
    if (results.length >= limit) break;
  }
  const top = results[0]?.score || 1;
  return results.map(({ passage, score }) => ({
    path: passage.path,
    url: `${index.origin}${passage.path}`,
    lang: passage.lang,
    title: passage.title,
    heading: passage.heading,
    text: passage.text,
    score: Math.round((score / top) * 1000) / 1000,
  }));
}

export const passageLang = (passage) => baseLang(passage?.lang);

export function formatResultsMarkdown(query, results) {
  const lines = [`# Search results for "${oneLine(query)}"`, ''];
  if (!results.length) {
    lines.push('No matching passages. Try fewer or different words, or start from /llms.txt.');
    return `${lines.join('\n')}\n`;
  }
  for (const result of results) {
    lines.push(
      `## ${result.path}`,
      '',
      `score: ${result.score.toFixed(3)}`,
      `url: ${result.url}`,
      `title: ${oneLine(result.title)}`,
      ...(result.heading && result.heading !== result.title ? [`section: ${oneLine(result.heading)}`] : []),
      ...(result.lang ? [`lang: ${result.lang}`] : []),
      '',
      result.text,
      '',
    );
  }
  return `${lines.join('\n')}`;
}

export function usageMarkdown(origin) {
  return [
    '# Time Mission site search',
    '',
    'Search this site and get ranked Markdown passages back (retrieved content, not generated answers).',
    '',
    `- GET ${origin}${AGENT_SEARCH_PATH}?q={query}`,
    `- QUERY ${origin}${AGENT_SEARCH_PATH} with a text/plain body, or JSON {"q": "..."}`,
    `- Optional: limit=1-${MAX_RESULT_LIMIT} (default ${DEFAULT_RESULT_LIMIT}), lang=en|es|nl|fr`,
    '',
    `Site overview: ${origin}/llms.txt`,
    '',
  ].join('\n');
}

function oneLine(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}
