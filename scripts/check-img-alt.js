'use strict';
/**
 * check-img-alt.js
 *
 * Reads every built page in dist/ and fails when an image has no text alternative.
 * It is a static check: it parses the HTML files directly, with no server or browser,
 * so it covers every page in a few seconds and cannot time out.
 *
 * It enforces what the axe rules this replaced (image-alt, role-img-alt, video-caption)
 * caught on this site:
 * - <img> needs an alt attribute (alt="" marks a decorative image), unless it is hidden
 *   from assistive technology or labelled with aria-label, aria-labelledby or title.
 * - An element with role="img" needs a label; an <svg role="img"> may use a <title> child.
 * - <input type="image"> needs alt text.
 * - A <video> that can play sound (not muted) needs a captions or subtitles track.
 * - Alt text must not be a file name (for example "IMG_1234.jpg" or "hero.webp").
 *
 * Requires a build first (dist/ must exist).
 * Usage: node scripts/check-img-alt.js [--dist <dir>]
 */

const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('parse5');
const { listDeployableHtmlPages, printCheckErrors } = require('./lib/validation-core');

const root = path.resolve(__dirname, '..');

function attrMap(node) {
  const attrs = new Map();
  for (const attr of node.attrs || []) attrs.set(attr.name.toLowerCase(), attr.value);
  return attrs;
}

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

const FILE_NAME_ALT = /^[\w\s.-]*\.(?:jpe?g|png|webp|gif|avif|svg|heic|tiff?)$|^(?:img|dsc|dscn|pxl|image|photo)[-_ ]?\d+$/i;

/** True when the element or an ancestor hides it from assistive technology. */
function isHidden(node) {
  for (let current = node; current && current.nodeName !== '#document'; current = current.parentNode) {
    const attrs = attrMap(current);
    if (attrs.get('aria-hidden') === 'true' || attrs.has('hidden')) return true;
  }
  return false;
}

/** Labelled the way axe accepts: aria-label, aria-labelledby pointing at text, or title. */
function hasAccessibleLabel(attrs, idText) {
  if (hasText(attrs.get('aria-label')) || hasText(attrs.get('title'))) return true;
  const labelledBy = attrs.get('aria-labelledby');
  if (hasText(labelledBy)) {
    return labelledBy.split(/\s+/).some((id) => hasText(idText.get(id)));
  }
  return false;
}

function textContent(node) {
  if (node.nodeName === '#text') return node.value;
  return (node.childNodes || []).map(textContent).join('');
}

function describe(node) {
  const attrs = (node.attrs || [])
    .filter((attr) => ['src', 'id', 'class', 'role', 'alt'].includes(attr.name))
    .map((attr) => `${attr.name}="${attr.value.slice(0, 80)}"`)
    .join(' ');
  return `<${node.nodeName}${attrs ? ` ${attrs}` : ''}>`;
}

function checkPage(html, label, errors) {
  const document = parse(html);
  const elements = [];
  const idText = new Map();
  (function walk(node) {
    if (node.tagName) {
      elements.push(node);
      const id = (node.attrs || []).find((attr) => attr.name === 'id');
      if (id) idText.set(id.value, textContent(node));
    }
    // <template> content is inert until a script clones it, and then the clone is checked
    // where it lands, so it is walked like any other markup here.
    const children = node.nodeName === 'template' && node.content ? node.content.childNodes : node.childNodes;
    for (const child of children || []) walk(child);
  })(document);

  for (const node of elements) {
    const attrs = attrMap(node);
    const role = (attrs.get('role') || '').trim().toLowerCase();
    const presentational = role === 'none' || role === 'presentation';

    if (node.tagName === 'img') {
      const alt = attrs.get('alt');
      if (alt === undefined && !presentational && !isHidden(node) && !hasAccessibleLabel(attrs, idText)) {
        errors.push(`${label}: image has no alt attribute (use alt="" if it is decorative): ${describe(node)}`);
      }
      if (hasText(alt) && FILE_NAME_ALT.test(alt.trim())) {
        errors.push(`${label}: alt text is a file name, describe the image instead: ${describe(node)}`);
      }
      continue;
    }

    if (role === 'img' && !isHidden(node) && !hasAccessibleLabel(attrs, idText)) {
      const svgTitle = node.tagName === 'svg'
        && (node.childNodes || []).some((child) => child.tagName === 'title' && hasText(textContent(child)));
      if (!svgTitle) errors.push(`${label}: role="img" element has no label: ${describe(node)}`);
      continue;
    }

    if (node.tagName === 'input' && (attrs.get('type') || '').toLowerCase() === 'image') {
      if (!hasText(attrs.get('alt')) && !hasAccessibleLabel(attrs, idText)) {
        errors.push(`${label}: image button has no alt text: ${describe(node)}`);
      }
      continue;
    }

    if (node.tagName === 'video' && !attrs.has('muted') && !isHidden(node)) {
      const captioned = (node.childNodes || []).some((child) => {
        if (child.tagName !== 'track') return false;
        const kind = (attrMap(child).get('kind') || '').toLowerCase();
        return kind === 'captions' || kind === 'subtitles';
      });
      if (!captioned) {
        errors.push(`${label}: video can play sound but has no captions track (add <track kind="captions"> or mark it muted): ${describe(node)}`);
      }
    }
  }
}

function main() {
  const distArg = process.argv.indexOf('--dist');
  const distRoot = path.resolve(root, distArg !== -1 ? process.argv[distArg + 1] : 'dist');
  if (!fs.existsSync(distRoot)) {
    console.error(`check-img-alt: ${path.relative(root, distRoot) || distRoot} does not exist; build the site first.`);
    process.exit(1);
  }

  const pages = listDeployableHtmlPages(distRoot);
  if (!pages.length) {
    console.error('check-img-alt: no built pages found.');
    process.exit(1);
  }

  const errors = [];
  for (const file of pages) {
    checkPage(fs.readFileSync(file, 'utf8'), path.relative(distRoot, file), errors);
  }

  if (errors.length) {
    printCheckErrors('Image alt text check', errors);
    process.exit(1);
  }
  console.log(`Image alt text check passed for ${pages.length} built pages.`);
}

if (require.main === module) main();

module.exports = { checkPage, FILE_NAME_ALT };
