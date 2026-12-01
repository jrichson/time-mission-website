#!/usr/bin/env node
// Writes cms/lib/hours-copy-i18n.js, the CMS's copy of js/hours-copy-i18n.js. The CMS deploys
// on its own, without the site's js/ folder, so it carries a generated ES-module copy.
// tests/hours-copy-i18n.test.mjs fails when the copy is out of date.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SOURCE = path.join(root, 'js/hours-copy-i18n.js');
export const TARGET = path.join(root, 'cms/lib/hours-copy-i18n.js');

export function cmsHoursCopyModule(source = fs.readFileSync(SOURCE, 'utf8')) {
  return [
    '// GENERATED from js/hours-copy-i18n.js by scripts/sync-hours-copy-i18n.mjs. Do not edit.',
    'const module = { exports: {} };',
    '',
    source.trimEnd(),
    '',
    'export default module.exports;',
    '',
  ].join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(TARGET, cmsHoursCopyModule(), 'utf8');
  console.log(`Wrote ${path.relative(root, TARGET)}`);
}
