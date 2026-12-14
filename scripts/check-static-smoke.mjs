#!/usr/bin/env node
// Smoke checks that only read the built site, so they run without a server or browser.
//
// Each file in scripts/static-smoke/ (except dom.mjs) exports `checks`: a list of
// { name, profile?: 'us' | 'eu', run() }. `run` throws (node:assert) on failure. Every check
// runs, and all failures are listed together. Checks for the other profile are skipped.
//
// Usage: node scripts/check-static-smoke.mjs [--grep <text>]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DIST, REPO_ROOT } from './static-smoke/dom.mjs';

const profile = String(process.env.TM_SITE_PROFILE || 'us').trim().toLowerCase();
const grepAt = process.argv.indexOf('--grep');
const grep = grepAt !== -1 ? process.argv[grepAt + 1] : null;

if (!fs.existsSync(DIST)) {
  console.error('Static smoke checks: dist/ is missing; build the site first.');
  process.exit(1);
}

const dir = path.join(REPO_ROOT, 'scripts', 'static-smoke');
const files = fs.readdirSync(dir).filter((name) => name.endsWith('.mjs') && name !== 'dom.mjs').sort();

const failures = [];
let ran = 0;
for (const file of files) {
  const { checks } = await import(pathToFileURL(path.join(dir, file)).href);
  for (const check of checks) {
    if (check.profile && check.profile !== profile) continue;
    if (grep && !check.name.includes(grep)) continue;
    ran += 1;
    try {
      await check.run();
    } catch (error) {
      failures.push(`${file.replace(/\.mjs$/, '')} › ${check.name}\n    ${String(error.message || error).split('\n').join('\n    ')}`);
    }
  }
}

if (failures.length) {
  console.error(`Static smoke checks failed (${failures.length} of ${ran}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(`Static smoke checks passed: ${ran} checks for the ${profile.toUpperCase()} build.`);
