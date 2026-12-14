// Read built pages from dist/ and query them without a browser.
//
// The browser smoke suite used to load pages just to read markup the build had already
// written. These helpers answer the same questions from the HTML files: a parse5 tree
// plus a small CSS selector matcher (tag, #id, .class, [attr], [attr=v], [attr^=v],
// [attr$=v], [attr*=v], :not(simple), descendant " " and child ">" combinators, and
// comma lists). Text is the element's text content with whitespace collapsed; it does
// not know about CSS, so a check that depends on what is visible needs a browser.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'parse5';

export const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
// TM_STATIC_SMOKE_DIST points at another build (e.g. a saved EU build) without rebuilding.
export const DIST = path.resolve(process.env.TM_STATIC_SMOKE_DIST || path.join(REPO_ROOT, 'dist'));

/** The dist file a clean route is served from, or null. */
export function routeFile(route) {
  const clean = route.split(/[?#]/)[0].replace(/\/+$/, '');
  const candidates = clean === ''
    ? ['index.html']
    : [`${clean.slice(1)}.html`, `${clean.slice(1)}/index.html`];
  for (const candidate of candidates) {
    const file = path.join(DIST, candidate);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

const pageCache = new Map();

/** Parsed page for a clean route such as '/nl/eindhoven'. Throws when the build has no such page. */
export function page(route) {
  if (pageCache.has(route)) return pageCache.get(route);
  const file = routeFile(route);
  if (!file) throw new Error(`${route}: no built page in dist/`);
  const html = fs.readFileSync(file, 'utf8');
  const result = wrap(parse(html), { route, file, html });
  pageCache.set(route, result);
  return result;
}

export function distFile(relative) {
  return fs.readFileSync(path.join(DIST, relative), 'utf8');
}

export function distExists(relative) {
  return fs.existsSync(path.join(DIST, relative));
}

function wrap(document, meta) {
  const elements = [];
  (function walk(node, parent) {
    for (const child of node.childNodes || []) {
      if (child.tagName) {
        child._parentElement = parent;
        elements.push(child);
        walk(child.tagName === 'template' && child.content ? child.content : child, child);
      }
    }
  })(document, null);
  return {
    ...meta,
    document,
    $: (selector) => elements.find((el) => matches(el, selector)) || null,
    $$: (selector) => elements.filter((el) => matches(el, selector)),
    title: () => text(elements.find((el) => el.tagName === 'title') || { childNodes: [] }),
    meta: (name) => {
      const el = elements.find((node) => node.tagName === 'meta'
        && (attr(node, 'name') === name || attr(node, 'property') === name));
      return el ? attr(el, 'content') : null;
    },
    lang: () => attr(elements.find((el) => el.tagName === 'html'), 'lang'),
  };
}

export function attr(el, name) {
  if (!el) return null;
  const found = (el.attrs || []).find((a) => a.name === name);
  return found ? found.value : null;
}

export function hasClass(el, name) {
  return (attr(el, 'class') || '').split(/\s+/).includes(name);
}

/** Text content with runs of whitespace collapsed, scripts and styles left out. */
export function text(el) {
  const parts = [];
  (function walk(node) {
    if (node.nodeName === '#text') parts.push(node.value);
    if (node.tagName === 'script' || node.tagName === 'style') return;
    const children = node.tagName === 'template' && node.content ? node.content.childNodes : node.childNodes;
    for (const child of children || []) walk(child);
  })(el);
  return parts.join('').replace(/\s+/g, ' ').trim();
}

// ---- selector matching -------------------------------------------------------------

const selectorCache = new Map();

function parseSelectorList(selector) {
  if (selectorCache.has(selector)) return selectorCache.get(selector);
  const list = splitTop(selector, ',').map((part) => parseComplex(part.trim()));
  selectorCache.set(selector, list);
  return list;
}

function splitTop(value, separator) {
  const out = [];
  let depth = 0;
  let quote = null;
  let current = '';
  for (const ch of value) {
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (ch === separator && depth === 0) {
      out.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  out.push(current);
  return out;
}

// A complex selector as [{ compound, combinator }] from left to right.
function parseComplex(selector) {
  const steps = [];
  let combinator = ' ';
  const tokens = selector.replace(/\s*>\s*/g, ' > ').trim().split(/\s+(?![^[(]*[\])])/);
  for (const token of tokens) {
    if (token === '>') {
      combinator = '>';
      continue;
    }
    steps.push({ compound: parseCompound(token), combinator });
    combinator = ' ';
  }
  return steps;
}

function parseCompound(token) {
  const parts = { tag: null, ids: [], classes: [], attrs: [], nots: [] };
  const re = /^([a-zA-Z][\w-]*|\*)|#([\w-]+)|\.([\w-]+)|\[([\w:-]+)(?:([*^$~|]?=)(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]|:not\(([^)]*)\)/g;
  let match;
  let consumed = 0;
  while ((match = re.exec(token))) {
    if (match.index !== consumed) break;
    consumed = re.lastIndex;
    if (match[1]) parts.tag = match[1] === '*' ? null : match[1].toLowerCase();
    else if (match[2]) parts.ids.push(match[2]);
    else if (match[3]) parts.classes.push(match[3]);
    else if (match[4]) parts.attrs.push({ name: match[4], op: match[5] || null, value: match[6] ?? match[7] ?? match[8] ?? '' });
    else if (match[9]) parts.nots.push(parseCompound(match[9].trim()));
  }
  if (consumed !== token.length) throw new Error(`static-smoke: unsupported selector "${token}"`);
  return parts;
}

function matchesCompound(el, c) {
  if (c.tag && el.tagName !== c.tag) return false;
  for (const id of c.ids) if (attr(el, 'id') !== id) return false;
  for (const name of c.classes) if (!hasClass(el, name)) return false;
  for (const a of c.attrs) {
    const value = attr(el, a.name);
    if (value === null) return false;
    if (!a.op) continue;
    if (a.op === '=' && value !== a.value) return false;
    if (a.op === '^=' && !value.startsWith(a.value)) return false;
    if (a.op === '$=' && !value.endsWith(a.value)) return false;
    if (a.op === '*=' && !value.includes(a.value)) return false;
    if (a.op === '~=' && !value.split(/\s+/).includes(a.value)) return false;
    if (a.op === '|=' && value !== a.value && !value.startsWith(`${a.value}-`)) return false;
  }
  for (const not of c.nots) if (matchesCompound(el, not)) return false;
  return true;
}

function matchesComplex(el, steps, index = steps.length - 1) {
  if (!matchesCompound(el, steps[index].compound)) return false;
  if (index === 0) return true;
  const { combinator } = steps[index];
  if (combinator === '>') return Boolean(el._parentElement) && matchesComplex(el._parentElement, steps, index - 1);
  for (let ancestor = el._parentElement; ancestor; ancestor = ancestor._parentElement) {
    if (matchesComplex(ancestor, steps, index - 1)) return true;
  }
  return false;
}

export function matches(el, selector) {
  return parseSelectorList(selector).some((steps) => matchesComplex(el, steps));
}
