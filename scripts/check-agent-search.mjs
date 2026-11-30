#!/usr/bin/env node
// Verifies the agent site search is wired end to end in dist/: the index exists
// and answers a basic query, every indexed page advertises the endpoint with
// <meta name="agent:*"> tags for this profile's origin, Pages routes the
// endpoint to the function, and llms.txt documents it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AGENT_SEARCH_INDEX_PATH,
  AGENT_SEARCH_INDEX_VERSION,
  AGENT_SEARCH_PATH,
  searchIndex,
} from '../functions/_shared/agent-search.mjs';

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

const routes = JSON.parse(fs.readFileSync(path.join(distDir, '_routes.json'), 'utf8'));
if (!routes.include?.includes(AGENT_SEARCH_PATH)) errors.push(`dist/_routes.json does not route ${AGENT_SEARCH_PATH} to Functions`);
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
console.log(`Agent search check passed (${index.passages.length} passages).`);
