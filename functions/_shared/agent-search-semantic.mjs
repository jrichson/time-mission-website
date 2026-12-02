// Semantic half of the agent site search (see agent-search.mjs for the keyword
// half). Passages are embedded at build time with Workers AI's multilingual
// bge-m3 model and shipped with the deploy as int8 vectors, so each deploy
// carries the vectors that match its own passages. At query time the function
// embeds the question with the same model, compares it with every passage
// (a few thousand at most) and fuses that ranking with the keyword ranking.

import { assembleResults, keywordRanking, passageLang } from './agent-search.mjs';

export const EMBEDDING_MODEL = '@cf/baai/bge-m3';
export const EMBEDDING_DIMS = 1024;
export const AGENT_SEARCH_VECTORS_PATH = '/data/agent-search-vectors.bin';

// Passages below this cosine similarity never enter the results on meaning
// alone; they can still appear through the keyword ranking.
export const MIN_SEMANTIC_SIMILARITY = 0.45;

// Text that represents a passage. Built the same way at build time and in
// tests so a passage's vector always describes the text agents get back.
export function passageEmbeddingText(passage) {
  const lines = [passage.title, passage.heading !== passage.title ? passage.heading : '', passage.text];
  return lines.filter(Boolean).join('\n');
}

function normalize(vector) {
  let norm = 0;
  for (const v of vector) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  return vector.map((v) => v / norm);
}

// Unit-length float vectors -> one Int8Array (row per passage, values * 127).
export function quantizeVectors(vectors) {
  const out = new Int8Array(vectors.length * EMBEDDING_DIMS);
  vectors.forEach((vector, row) => {
    if (vector.length !== EMBEDDING_DIMS) throw new Error(`expected ${EMBEDDING_DIMS} dimensions, got ${vector.length}`);
    const unit = normalize(vector);
    for (let d = 0; d < EMBEDDING_DIMS; d += 1) {
      out[row * EMBEDDING_DIMS + d] = Math.max(-127, Math.min(127, Math.round(unit[d] * 127)));
    }
  });
  return out;
}

// Cosine similarity of the query with every passage, as [passageIndex, similarity]
// sorted best first, keeping those at or above minSimilarity.
export function semanticRanking(queryVector, vectors, { minSimilarity = MIN_SEMANTIC_SIMILARITY, allow = null } = {}) {
  const query = normalize(Array.from(queryVector));
  const rows = Math.floor(vectors.length / EMBEDDING_DIMS);
  const ranked = [];
  for (let row = 0; row < rows; row += 1) {
    if (allow && !allow(row)) continue;
    let dot = 0;
    const base = row * EMBEDDING_DIMS;
    for (let d = 0; d < EMBEDDING_DIMS; d += 1) dot += query[d] * vectors[base + d];
    const similarity = dot / 127;
    if (similarity >= minSimilarity) ranked.push([row, similarity]);
  }
  return ranked.sort((a, b) => b[1] - a[1]);
}

// Reciprocal rank fusion of the keyword and semantic rankings. Each list is
// [passageIndex, ...] best first. A passage both rankings agree on rises; a
// strong hit in either still places well.
export const RRF_K = 20;
export const SEMANTIC_WEIGHT = 1;
export function fuseRankings(keyword, semantic, { keywordWeight = 1, semanticWeight = SEMANTIC_WEIGHT, k = RRF_K } = {}) {
  const scores = new Map();
  keyword.forEach((i, rank) => scores.set(i, (scores.get(i) || 0) + keywordWeight / (k + rank + 1)));
  semantic.forEach((i, rank) => scores.set(i, (scores.get(i) || 0) + semanticWeight / (k + rank + 1)));
  return [...scores].sort((a, b) => b[1] - a[1]);
}

// One query embedding from the Workers AI binding, or null on any failure or
// timeout so the caller can fall back to keyword results.
export async function embedQuery(ai, text, { timeoutMs = 1500 } = {}) {
  if (!ai?.run) return null;
  let timer;
  try {
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(null), timeoutMs); });
    const result = await Promise.race([ai.run(EMBEDDING_MODEL, { text: [text] }), timeout]);
    const vector = result?.data?.[0];
    return Array.isArray(vector) && vector.length === EMBEDDING_DIMS ? vector : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Keyword ranking fused with the semantic ranking. Without vectors or a query
// vector it returns the keyword results unchanged. A `diagnostics` object, when
// given, receives how many passages matched by keyword and the best semantic
// similarity (null without semantic ranking), so callers can spot weak answers.
export function hybridSearch(index, query, { vectors = null, queryVector = null, limit, lang = '', tuning = {}, diagnostics = null } = {}) {
  const { ranked, preferredLang } = keywordRanking(index, query, { lang });
  if (diagnostics) {
    diagnostics.keywordMatches = ranked.length;
    diagnostics.bestSimilarity = null;
  }
  if (!vectors || !queryVector) return assembleResults(index, ranked, limit);
  const wantLang = String(lang || '').toLowerCase();
  const allow = wantLang
    ? (row) => String(index.passages[row]?.lang || '').toLowerCase().startsWith(wantLang)
    : null;
  const minSimilarity = tuning.minSimilarity ?? MIN_SEMANTIC_SIMILARITY;
  const semanticRanked = semanticRanking(queryVector, vectors, { allow, minSimilarity: 0 });
  if (diagnostics) diagnostics.bestSimilarity = semanticRanked[0]?.[1] ?? null;
  const semantic = semanticRanked.filter(([, similarity]) => similarity >= minSimilarity).slice(0, FUSION_DEPTH).map(([row]) => row);
  const keyword = ranked.slice(0, FUSION_DEPTH).map(([i]) => i);
  let fused = fuseRankings(keyword, semantic, tuning);
  // Meaning crosses languages, so keep the keyword step's language preference:
  // a Dutch question should get the Dutch copy of a page first.
  if (preferredLang) {
    fused = fused
      .map(([i, score]) => [i, passageLang(index.passages[i]) === preferredLang ? score * LANGUAGE_BOOST : score])
      .sort((a, b) => b[1] - a[1]);
  }
  return assembleResults(index, fused, limit);
}

const FUSION_DEPTH = 50;
const LANGUAGE_BOOST = 1.3;
