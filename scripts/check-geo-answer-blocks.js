'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { resolveSiteProfile } = require('../config/site-profiles.mjs');
const { findJsonLdNodes } = require('./lib/rendered-page-contract');

const root = path.resolve(__dirname, '..');
const errors = [];
const profile = resolveSiteProfile(process.env);

function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
}

function normalize(value) {
  return String(value || '').replace(/\s+/g, ' ').replace(/\s+([,.:;!?])/g, '$1').trim();
}

function decodeHtmlEntities(value) {
  return String(value || '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_match, dec) => String.fromCodePoint(Number.parseInt(dec, 10)));
}

function renderedText(value) {
  return decodeHtmlEntities(value)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
}

function wordCount(value) {
  return normalize(value).split(/\s+/).filter(Boolean).length;
}

function requireFile(rel) {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) {
    errors.push(`Missing ${rel} — run npm run build:astro first`);
    return '';
  }
  return fs.readFileSync(abs, 'utf8');
}

const geo = loadJson('src/data/site/geo-answer-blocks.json');
const registry = require('../src/lib/route-registry.mjs').routeRegistry;
const requiredKeys = ['whatIsTimeMission', 'missions', 'groups', 'locations', 'faq'];
const activeBlocks = {
  ...(geo.blocks || {}),
  ...(geo.profiles?.[profile.id] || {}),
};

// The US Locations block is generated from location status (src/lib/locations-answer.mjs), so the
// expected text is rebuilt here from the same data instead of read from the catalog.
const generatedKeys = new Set();
if (activeBlocks.locations && activeBlocks.locations.generated === true) {
  const { buildLocationsAnswer, locationsAnswerLists } = require('../src/lib/locations-answer.mjs');
  const locationsDoc = loadJson('data/locations.json');
  const locations = Array.isArray(locationsDoc) ? locationsDoc : locationsDoc.locations || [];
  const lists = locationsAnswerLists(locations);
  const answer = buildLocationsAnswer(locations);
  activeBlocks.locations = { ...activeBlocks.locations, ...answer };
  generatedKeys.add('locations');
  if (lists.openUs.length === 0) errors.push('locations: generated answer lists no open US venues');
  for (const name of [...lists.openUs, ...lists.comingSoon]) {
    if (!answer.text.includes(name)) errors.push(`locations: generated answer is missing ${name}`);
  }
}
const allBlocks = Object.entries(activeBlocks);

for (const key of requiredKeys) {
  if (!geo.blocks || !geo.blocks[key]) {
    errors.push(`geo-answer-blocks.json missing required block "${key}"`);
  }
}

for (const [key, block] of allBlocks) {
  if (!block || typeof block.heading !== 'string' || !block.heading.trim()) {
    errors.push(`${key}: heading must be a non-empty string`);
  }
  if (!block || typeof block.publicPath !== 'string' || !block.publicPath.startsWith('/')) {
    errors.push(`${key}: publicPath must be an absolute public path`);
  }
  if (!block || typeof block.text !== 'string' || !block.text.trim()) {
    errors.push(`${key}: text must be a non-empty string`);
    continue;
  }
  const words = wordCount(block.text);
  // A generated block grows and shrinks with the venue list, so it gets a wider band.
  const [minWords, maxWords] = generatedKeys.has(key) ? [110, 200] : [134, 167];
  if (words < minWords || words > maxWords) {
    errors.push(`${key}: expected ${minWords}-${maxWords} words, found ${words}`);
  }
}

const routeByCanonical = new Map((registry.routes || []).map((route) => [route.canonicalPath, route]));
const publicBlocks = requiredKeys.map((key) => [key, activeBlocks[key]]).filter(([, block]) => block);

for (const [key, block] of publicBlocks) {
  const route = routeByCanonical.get(block.publicPath);
  if (!route) {
    errors.push(`${key}: publicPath ${block.publicPath} is not a registered public route`);
    continue;
  }
  const rel = route.outputFile.replace(/^\//, '');
  const body = requireFile(path.join('dist', rel));
  if (!body) continue;
  const normalizedBody = normalize(renderedText(body));
  if (!normalizedBody.toLowerCase().includes(normalize(block.heading).toLowerCase())) {
    errors.push(`${rel}: missing visible GEO heading for ${key}`);
  }
  if (!normalizedBody.includes(normalize(block.text))) {
    errors.push(`${rel}: missing visible GEO answer block for ${key}`);
  }
}

for (const rel of ['dist/llms-full.txt', 'dist/ai-context.md']) {
  const body = requireFile(rel);
  if (!body) continue;
  const normalizedBody = normalize(body);
  for (const [key, block] of allBlocks) {
    if (!normalizedBody.includes(normalize(block.heading))) {
      errors.push(`${rel}: missing shared GEO heading for ${key}`);
    }
    if (!normalizedBody.includes(normalize(block.text))) {
      errors.push(`${rel}: missing shared GEO answer block for ${key}`);
    }
  }
}

const imageExpectations = [
  {
    rel: 'dist/index.html',
    id: `${profile.origin}/#primaryimage`,
    url: `${profile.origin}/assets/photos/experiences/magma-mayhem-hero-poster.jpg`,
  },
  {
    rel: 'dist/missions.html',
    id: `${profile.origin}/missions#primaryimage`,
    url: `${profile.origin}/assets/photos/experiences/experiences-hero.jpg`,
  },
  {
    rel: 'dist/groups.html',
    id: `${profile.origin}/groups#primaryimage`,
    url: `${profile.origin}/assets/video/groups-hero-poster.jpg`,
  },
];

for (const expected of imageExpectations) {
  const body = requireFile(expected.rel);
  if (!body) continue;
  const images = findJsonLdNodes(body, 'ImageObject');
  const match = images.find((node) => node['@id'] === expected.id && node.url === expected.url);
  if (!match) {
    errors.push(`${expected.rel}: missing ImageObject ${expected.id}`);
  }
}

if (errors.length) {
  console.error('GEO answer block check failed:');
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`GEO answer block check passed for ${publicBlocks.length} public blocks and ${imageExpectations.length} media nodes.`);
