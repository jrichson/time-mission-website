#!/usr/bin/env node
// Writes dist/data/agent-search-index.json, the index behind /.well-known/search.
//
// Source of truth for what is searchable is the built sitemap: every URL listed
// there (and not marked noindex) is split into heading-led passages taken from
// its <main> element. The citation-ready Markdown files (ai-context.md,
// pricing.md) are indexed too. Runs on the final HTML, so CMS overrides and the
// active site profile (US/EU) are already applied. Each passage is also
// embedded with Workers AI into dist/data/agent-search-vectors.bin for the
// semantic half of the search.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import { AGENT_SEARCH_INDEX_PATH, buildIndexDocument } from '../functions/_shared/agent-search.mjs';
import {
  AGENT_SEARCH_VECTORS_PATH,
  EMBEDDING_DIMS,
  EMBEDDING_MODEL,
  passageEmbeddingText,
  quantizeVectors,
} from '../functions/_shared/agent-search-semantic.mjs';
import { embedTexts, resolveCredentials } from './lib/workers-ai-embeddings.mjs';

const MAX_PASSAGE_CHARS = 1200;
const MIN_PASSAGE_CHARS = 40;
const MARKDOWN_SOURCES = ['ai-context.md', 'pricing.md'];
const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'template', 'svg', 'iframe', 'video', 'audio', 'picture', 'form', 'button', 'select', 'nav']);
const HEADING_TAGS = new Set(['h1', 'h2', 'h3']);
const BLOCK_TAGS = new Set(['p', 'li', 'div', 'section', 'article', 'summary', 'details', 'dt', 'dd', 'td', 'th', 'tr', 'br', 'h4', 'h5', 'h6', 'blockquote', 'address', 'ul', 'ol', 'table']);

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function attr(node, name) {
  return node.attrs?.find((a) => a.name === name)?.value;
}

function findFirst(node, predicate) {
  if (predicate(node)) return node;
  for (const child of node.childNodes || []) {
    const found = findFirst(child, predicate);
    if (found) return found;
  }
  if (node.content) return findFirst(node.content, predicate);
  return null;
}

function findAll(node, predicate, out = []) {
  if (predicate(node)) out.push(node);
  for (const child of node.childNodes || []) findAll(child, predicate, out);
  return out;
}

function textOf(node) {
  if (node.nodeName === '#text') return node.value;
  if (SKIP_TAGS.has(node.nodeName)) return '';
  return (node.childNodes || []).map(textOf).join(BLOCK_TAGS.has(node.nodeName) ? ' ' : '');
}

// Text of a node including button labels (FAQ questions are buttons).
function plainText(node) {
  if (node.nodeName === '#text') return node.value;
  if (['script', 'style', 'svg', 'template', 'noscript'].includes(node.nodeName)) return '';
  return (node.childNodes || []).map(plainText).join(BLOCK_TAGS.has(node.nodeName) ? ' ' : '');
}

function hasClass(node, name) {
  return (attr(node, 'class') || '').split(/\s+/).includes(name);
}

// FAQ accordions, as [item, question, answer] classes. The question is a
// <button>, the answer a sibling panel.
const FAQ_MARKUP = [
  ['faq-item', 'faq-question', 'faq-answer'],
  ['mini-faq-item', 'mini-faq-q', 'mini-faq-a'],
];

function faqPassage(node) {
  const markup = FAQ_MARKUP.find(([item]) => hasClass(node, item));
  if (!markup) return null;
  const question = findFirst(node, (n) => hasClass(n, markup[1]));
  const answer = findFirst(node, (n) => hasClass(n, markup[2]));
  if (!question || !answer) return null;
  const heading = clean(plainText(question));
  const text = clean(plainText(answer));
  return heading && text ? { heading, text: truncate(text) } : null;
}

function clean(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function truncate(text) {
  if (text.length <= MAX_PASSAGE_CHARS) return text;
  const cut = text.slice(0, MAX_PASSAGE_CHARS);
  const sentenceEnd = cut.lastIndexOf('. ');
  return `${sentenceEnd > MAX_PASSAGE_CHARS * 0.6 ? cut.slice(0, sentenceEnd + 1) : cut.trimEnd()} …`;
}

// Walks <main> in document order; each h1-h3 opens a new passage, and each
// FAQ item becomes its own question-and-answer passage.
function passagesFromMain(main) {
  const sections = [];
  let current = { heading: '', parts: [] };
  const flush = () => {
    const text = clean(current.parts.join(' '));
    if (text.length >= MIN_PASSAGE_CHARS) sections.push({ heading: current.heading, text: truncate(text) });
  };
  const walk = (node) => {
    if (node.nodeName === '#text') {
      current.parts.push(node.value);
      return;
    }
    if (SKIP_TAGS.has(node.nodeName)) return;
    if (attr(node, 'aria-hidden') === 'true' || attr(node, 'hidden') !== undefined) return;
    const faq = node.attrs ? faqPassage(node) : null;
    if (faq) {
      sections.push(faq);
      return;
    }
    if (HEADING_TAGS.has(node.nodeName)) {
      flush();
      current = { heading: clean(textOf(node)), parts: [] };
      return;
    }
    const block = BLOCK_TAGS.has(node.nodeName);
    if (block) current.parts.push(' ');
    for (const child of node.childNodes || []) walk(child);
    if (block) current.parts.push(' ');
  };
  walk(main);
  flush();
  return sections;
}

function passagesFromMarkdown(markdown) {
  const sections = [];
  let heading = '';
  let lines = [];
  const flush = () => {
    const text = clean(lines.join(' ').replace(/[*_`>]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'));
    if (text.length >= MIN_PASSAGE_CHARS) sections.push({ heading, text: truncate(text) });
  };
  for (const line of markdown.split('\n')) {
    const match = line.match(/^#{1,3}\s+(.*)$/);
    if (match) {
      flush();
      heading = clean(match[1]);
      lines = [];
    } else {
      lines.push(line);
    }
  }
  flush();
  return sections;
}

const DAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// Labels for the venue passage in each site language, so "openingstijden
// Antwerpen" or "horaires Bruxelles" find it on the localized page.
const VENUE_LABELS = {
  en: { heading: 'address, phone and opening hours', alsoListed: 'also listed as', address: 'Address', phone: 'Phone', email: 'Email', hours: 'Opening hours', holidays: 'Hours can change on holidays; check the venue page before visiting.', map: 'Map', days: DAY_ORDER },
  nl: { heading: 'adres, telefoon en openingstijden', alsoListed: 'ook bekend als', address: 'Adres', phone: 'Telefoon', email: 'E-mail', hours: 'Openingstijden (openingsuren)', holidays: 'Op feestdagen kunnen de openingstijden afwijken; bekijk de pagina van de locatie voor je bezoek.', map: 'Kaart', days: ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'] },
  fr: { heading: 'adresse, téléphone et horaires d’ouverture', alsoListed: 'aussi appelé', address: 'Adresse', phone: 'Téléphone', email: 'E-mail', hours: 'Horaires d’ouverture', holidays: 'Les horaires peuvent changer les jours fériés ; consultez la page du lieu avant votre visite.', map: 'Plan', days: ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'] },
  es: { heading: 'dirección, teléfono y horario', alsoListed: 'también conocido como', address: 'Dirección', phone: 'Teléfono', email: 'Correo electrónico', hours: 'Horario de apertura', holidays: 'El horario puede cambiar en días festivos; consulta la página del local antes de tu visita.', map: 'Mapa', days: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] },
};

function jsonLdNodes(doc) {
  const nodes = [];
  const scripts = findAll(doc, (n) => n.nodeName === 'script' && attr(n, 'type') === 'application/ld+json');
  for (const script of scripts) {
    let data;
    try {
      data = JSON.parse((script.childNodes || []).map((c) => c.value || '').join(''));
    } catch {
      continue;
    }
    const queue = Array.isArray(data) ? [...data] : [data];
    while (queue.length) {
      const node = queue.shift();
      if (!node || typeof node !== 'object') continue;
      nodes.push(node);
      if (Array.isArray(node['@graph'])) queue.push(...node['@graph']);
    }
  }
  return nodes;
}

function formatHours(specs, dayNames = DAY_ORDER) {
  const list = (Array.isArray(specs) ? specs : [specs]).filter(Boolean);
  const byDay = new Map();
  for (const spec of list) {
    const days = Array.isArray(spec.dayOfWeek) ? spec.dayOfWeek : [spec.dayOfWeek];
    for (const day of days) {
      const name = String(day || '').replace(/^https?:\/\/schema\.org\//, '');
      if (name && spec.opens && spec.closes) byDay.set(name, `${spec.opens}–${spec.closes}`);
    }
  }
  return DAY_ORDER.filter((d) => byDay.has(d)).map((d) => `${dayNames[DAY_ORDER.indexOf(d)]} ${byDay.get(d)}`).join('; ');
}

// A venue page's address, phone and hours live in its LocalBusiness JSON-LD,
// not in <main>. Turn that into a passage so "Antwerp opening hours" finds it.
// Only pages describing exactly one venue qualify, so the homepage and the
// locations index don't claim every venue's details.
function venuePassage(doc, lang) {
  const label = VENUE_LABELS[String(lang || '').slice(0, 2).toLowerCase()] || VENUE_LABELS.en;
  const venues = jsonLdNodes(doc).filter((n) => n.address && typeof n.address === 'object' && n.name);
  if (venues.length !== 1) return null;
  const venue = venues[0];
  const a = venue.address;
  const address = [a.streetAddress, [a.postalCode, a.addressLocality].filter(Boolean).join(' '), a.addressRegion, a.addressCountry]
    .filter(Boolean).join(', ');
  const parts = [`${venue.name}${venue.alternateName ? ` (${label.alsoListed} ${venue.alternateName})` : ''}.`];
  if (address) parts.push(`${label.address}: ${address}.`);
  if (venue.telephone) parts.push(`${label.phone}: ${venue.telephone}.`);
  if (venue.email) parts.push(`${label.email}: ${venue.email}.`);
  const hours = formatHours(venue.openingHoursSpecification, label.days);
  if (hours) parts.push(`${label.hours}: ${hours}. ${label.holidays}`);
  if (venue.hasMap) parts.push(`${label.map}: ${venue.hasMap}`);
  return { heading: `${venue.name}: ${label.heading}`, text: parts.join(' ') };
}

function htmlFileForPath(distDir, urlPath) {
  const trimmed = urlPath.replace(/\/+$/, '');
  const candidates = trimmed === ''
    ? ['index.html']
    : [`${trimmed.slice(1)}.html`, `${trimmed.slice(1)}/index.html`];
  return candidates.map((rel) => path.join(distDir, rel)).find((abs) => fs.existsSync(abs)) || null;
}

export function collectPassages(distDir) {
  const sitemap = fs.readFileSync(path.join(distDir, 'sitemap.xml'), 'utf8');
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  if (!urls.length) throw new Error('dist/sitemap.xml lists no URLs');
  const origin = new URL(urls[0]).origin;
  const passages = [];
  const missing = [];

  for (const url of urls) {
    const { pathname } = new URL(url);
    const file = htmlFileForPath(distDir, pathname);
    if (!file) {
      missing.push(pathname);
      continue;
    }
    const doc = parse(fs.readFileSync(file, 'utf8'));
    const robots = attr(findFirst(doc, (n) => n.nodeName === 'meta' && attr(n, 'name') === 'robots') || {}, 'content') || '';
    if (/noindex/i.test(robots)) continue;
    const html = findFirst(doc, (n) => n.nodeName === 'html');
    const lang = attr(html, 'lang') || '';
    const titleNode = findFirst(doc, (n) => n.nodeName === 'title');
    const title = clean(titleNode ? textOf(titleNode) : pathname);
    const description = attr(findFirst(doc, (n) => n.nodeName === 'meta' && attr(n, 'name') === 'description') || {}, 'content') || '';
    const main = findFirst(doc, (n) => n.nodeName === 'main')
      || findFirst(doc, (n) => n.nodeName === 'body');
    const sections = main ? passagesFromMain(main) : [];
    const venue = venuePassage(doc, lang);
    if (venue) sections.unshift(venue);
    if (clean(description).length >= MIN_PASSAGE_CHARS) {
      sections.unshift({ heading: title, text: clean(description) });
    }
    for (const section of sections) {
      passages.push({ path: pathname, lang, title, heading: section.heading || title, text: section.text });
    }
  }

  for (const rel of MARKDOWN_SOURCES) {
    const abs = path.join(distDir, rel);
    if (!fs.existsSync(abs)) continue;
    const markdown = fs.readFileSync(abs, 'utf8');
    const title = clean(markdown.match(/^#\s+(.*)$/m)?.[1] || rel);
    for (const section of passagesFromMarkdown(markdown)) {
      passages.push({ path: `/${rel}`, lang: 'en', title, heading: section.heading || title, text: section.text });
    }
  }

  // The same passage can appear on several pages (shared blocks); keep the first.
  const seen = new Set();
  const unique = passages.filter((p) => {
    const key = `${p.lang}|${p.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return { origin, passages: unique, missing };
}

// Whether the build must produce the semantic vectors. Releases
// (TM_RELEASE_COMMIT set) require them; other builds add them when Cloudflare
// credentials are available. TM_AGENT_SEARCH_SEMANTIC=required|off overrides.
export function semanticMode(env = process.env) {
  const explicit = String(env.TM_AGENT_SEARCH_SEMANTIC || '').trim().toLowerCase();
  if (explicit === 'off' || explicit === 'required') return explicit;
  return String(env.TM_RELEASE_COMMIT || '').trim() ? 'required' : 'optional';
}

// Embeds every passage with Workers AI and writes the int8 vectors beside the
// index. Returns the index's `semantic` entry, or null when skipped.
async function writeSemanticVectors(distDir, index, mode) {
  if (mode === 'off') return null;
  let credentials = null;
  try {
    credentials = await resolveCredentials(path.resolve(__dirname, '..'));
  } catch (error) {
    if (mode === 'required') throw error;
    console.warn(`Agent search: semantic vectors skipped (${error.message}).`);
    return null;
  }
  if (!credentials) {
    if (mode === 'required') throw new Error('Agent search: semantic vectors are required for a release, but there are no Cloudflare credentials. Run `npx wrangler login`.');
    console.warn('Agent search: semantic vectors skipped (no Cloudflare credentials); keyword search only.');
    return null;
  }
  const { vectors, embedded, cached } = await embedTexts(credentials, index.passages.map(passageEmbeddingText));
  const bytes = quantizeVectors(vectors);
  const outFile = path.join(distDir, AGENT_SEARCH_VECTORS_PATH.replace(/^\//, ''));
  fs.writeFileSync(outFile, bytes);
  console.log(`Agent search vectors: ${vectors.length} passages (${embedded} embedded, ${cached} cached, ${Math.round(bytes.length / 1024)} KB) → ${path.relative(process.cwd(), outFile)}`);
  return {
    model: EMBEDDING_MODEL,
    dims: EMBEDDING_DIMS,
    count: vectors.length,
    path: AGENT_SEARCH_VECTORS_PATH,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  };
}

export async function writeAgentSearchIndex(distDir, { mode = semanticMode() } = {}) {
  const { origin, passages, missing } = collectPassages(distDir);
  if (missing.length) {
    throw new Error(`Sitemap URLs with no built HTML: ${missing.join(', ')}`);
  }
  const index = buildIndexDocument({ origin, passages, generatedAt: new Date().toISOString() });
  const outFile = path.join(distDir, AGENT_SEARCH_INDEX_PATH.replace(/^\//, ''));
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const vectorsFile = path.join(distDir, AGENT_SEARCH_VECTORS_PATH.replace(/^\//, ''));
  fs.rmSync(vectorsFile, { force: true });
  const semantic = await writeSemanticVectors(distDir, index, mode);
  if (semantic) index.semantic = semantic;
  fs.writeFileSync(outFile, JSON.stringify(index));
  return { outFile, index };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const distDir = path.resolve(__dirname, '..', process.argv[2] || 'dist');
  const { outFile, index } = await writeAgentSearchIndex(distDir);
  const pages = new Set(index.passages.map((p) => p.path)).size;
  const kb = Math.round(fs.statSync(outFile).size / 1024);
  console.log(`Agent search index: ${index.passages.length} passages from ${pages} pages (${kb} KB) → ${path.relative(process.cwd(), outFile)}`);
}
