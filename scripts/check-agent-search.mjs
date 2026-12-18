#!/usr/bin/env node
// Verifies the agent site search is wired end to end in dist/: the index exists
// and answers a basic query, every indexed page advertises the endpoint with
// <meta name="agent:*"> tags for this profile's origin, Pages routes the
// endpoint to the function, and llms.txt documents it. When the index lists
// semantic vectors, the vector file must match it; releases require them, and
// the Pages config must bind Workers AI as AI.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AGENT_SEARCH_INDEX_PATH,
  AGENT_SEARCH_INDEX_VERSION,
  AGENT_SEARCH_PATH,
  searchIndex,
} from '../functions/_shared/agent-search.mjs';
import { EMBEDDING_DIMS, EMBEDDING_MODEL, semanticRanking } from '../functions/_shared/agent-search-semantic.mjs';
import { semanticMode } from './build-agent-search-index.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const errors = [];

const indexFile = path.join(distDir, AGENT_SEARCH_INDEX_PATH.replace(/^\//, ''));
let index = null;
if (!fs.existsSync(indexFile)) {
  errors.push(`Missing ${path.relative(root, indexFile)} (build step: scripts/build-agent-search-index.mjs)`);
} else {
  index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
  const kb = fs.statSync(indexFile).size / 1024;
  if (index.version !== AGENT_SEARCH_INDEX_VERSION) errors.push(`Index version ${index.version} != ${AGENT_SEARCH_INDEX_VERSION}`);
  if (!Array.isArray(index.passages) || index.passages.length < 50) errors.push(`Index has only ${index.passages?.length || 0} passages`);
  // Parsing must stay well inside the Workers Free CPU budget (10 ms/request).
  if (kb > 2048) errors.push(`Index is ${Math.round(kb)} KB; keep it under 2 MB so a cold parse stays cheap`);
  for (const [query, expectedPath] of [['faq', '/faq'], ['birthday party', '/groups/birthdays']]) {
    const results = searchIndex(index, query, { limit: 5 });
    if (!results.some((r) => r.path === expectedPath)) {
      errors.push(`Query "${query}" did not return ${expectedPath} (got ${results.map((r) => r.path).join(', ') || 'nothing'})`);
    }
  }
}

let semanticSummary = 'keyword only';
if (index) {
  const semantic = index.semantic;
  if (!semantic) {
    if (semanticMode() === 'required') errors.push('Index has no semantic vectors, which a release requires');
  } else {
    const file = path.join(distDir, String(semantic.path || '').replace(/^\//, ''));
    if (semantic.model !== EMBEDDING_MODEL || semantic.dims !== EMBEDDING_DIMS) {
      errors.push(`Vectors use ${semantic.model}/${semantic.dims}, the function expects ${EMBEDDING_MODEL}/${EMBEDDING_DIMS}`);
    } else if (semantic.count !== index.passages.length) {
      errors.push(`Vectors cover ${semantic.count} passages, the index has ${index.passages.length}`);
    } else if (!fs.existsSync(file)) {
      errors.push(`Missing ${path.relative(root, file)}`);
    } else {
      const bytes = fs.readFileSync(file);
      const vectors = new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length);
      if (bytes.length !== semantic.count * EMBEDDING_DIMS) errors.push(`${path.relative(root, file)} is ${bytes.length} bytes, expected ${semantic.count * EMBEDDING_DIMS}`);
      else if (crypto.createHash('sha256').update(bytes).digest('hex') !== semantic.sha256) errors.push(`${path.relative(root, file)} does not match the index checksum`);
      else {
        // Each passage's own vector must find that passage first.
        for (const row of [0, Math.floor(semantic.count / 2), semantic.count - 1]) {
          const query = Array.from(vectors.subarray(row * EMBEDDING_DIMS, (row + 1) * EMBEDDING_DIMS));
          const [top] = semanticRanking(query, vectors, { minSimilarity: 0 });
          if (index.passages[top?.[0]]?.text !== index.passages[row].text) errors.push(`Vector ${row} does not rank its own passage first`);
        }
        semanticSummary = `${semantic.count} vectors`;
      }
    }
  }
}
for (const config of ['wrangler.toml', 'wrangler.eu.toml.tmpl']) {
  const text = fs.readFileSync(path.join(root, config), 'utf8');
  if (!/^\[ai\]\s*\nbinding\s*=\s*"AI"/m.test(text)) errors.push(`${config} must bind Workers AI: [ai] binding = "AI"`);
}

const routes = JSON.parse(fs.readFileSync(path.join(distDir, '_routes.json'), 'utf8'));
// Cloudflare route rules: a trailing * matches any rest of the path, and
// excludes win over includes.
const routeMatches = (rule, pathname) => (rule.endsWith('*') ? pathname.startsWith(rule.slice(0, -1)) : rule === pathname);
const routedToFunctions = (pathname) => (routes.include || []).some((rule) => routeMatches(rule, pathname))
  && !(routes.exclude || []).some((rule) => (rule.startsWith('/*.') ? pathname.endsWith(rule.slice(2)) : routeMatches(rule, pathname)));
if (!routedToFunctions(AGENT_SEARCH_PATH)) errors.push(`dist/_routes.json does not route ${AGENT_SEARCH_PATH} to Functions`);
if (!fs.existsSync(path.join(root, 'functions', `${AGENT_SEARCH_PATH.replace(/^\//, '')}.js`))) {
  errors.push(`Missing functions${AGENT_SEARCH_PATH}.js`);
}

if (index) {
  const expectedEndpoint = `${index.origin}${AGENT_SEARCH_PATH}?q={query}`;
  const pages = [...new Set(index.passages.map((p) => p.path).filter((p) => !p.endsWith('.md')))];
  for (const pagePath of pages) {
    const rel = pagePath === '/' ? 'index.html' : `${pagePath.slice(1)}.html`;
    const file = [path.join(distDir, rel), path.join(distDir, pagePath.slice(1), 'index.html')].find((f) => fs.existsSync(f));
    if (!file) continue;
    const html = fs.readFileSync(file, 'utf8');
    const endpoint = html.match(/<meta name="agent:endpoint" content="([^"]*)"/)?.[1]?.replace(/&#123;|&lbrace;/g, '{').replace(/&#125;|&rbrace;/g, '}');
    if (endpoint !== expectedEndpoint) errors.push(`${pagePath}: agent:endpoint is ${endpoint ?? 'missing'}, expected ${expectedEndpoint}`);
    for (const name of ['agent:instructions', 'agent:method', 'agent:documentation']) {
      if (!html.includes(`<meta name="${name}"`)) errors.push(`${pagePath}: missing <meta name="${name}">`);
    }
  }
}

const llms = path.join(distDir, 'llms.txt');
if (!fs.existsSync(llms) || !fs.readFileSync(llms, 'utf8').includes(`${AGENT_SEARCH_PATH}?q={query}`)) {
  errors.push('dist/llms.txt does not document the agent search endpoint');
}

if (errors.length) {
  console.error('Agent search check failed:');
  for (const error of errors.slice(0, 40)) console.error(`- ${error}`);
  if (errors.length > 40) console.error(`- …and ${errors.length - 40} more`);
  process.exit(1);
}
console.log(`Agent search check passed (${index.passages.length} passages, ${semanticSummary}).`);
