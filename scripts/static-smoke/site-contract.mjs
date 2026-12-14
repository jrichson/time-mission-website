// Moved from tests/smoke/site-contract.spec.js (US and EU): the contract is an inline script
// the build writes into every page, so running that script is enough to read it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';
import { page, REPO_ROOT } from './dom.mjs';

const require = createRequire(import.meta.url);
require('tsx/cjs/api').register();
const { fingerprintAnalyticsLabels } = require('../lib/analytics-labels-fingerprint.cjs');
const { locationsFingerprintFromRecords } = require('../../src/lib/locations-fingerprint.ts');

function inlineScriptText(el) {
  return (el.childNodes || []).map((child) => child.value || '').join('');
}

/**
 * Runs the page's inline scripts that contain `marker`, in page order, in a bare sandbox
 * and returns its window. Only for self-contained bootstrap scripts.
 */
export function runInlineScripts(route, marker) {
  const built = page(route);
  const scripts = built.$$('script')
    .filter((el) => !el.attrs.some((a) => a.name === 'src'))
    .map(inlineScriptText)
    .filter((source) => source.includes(marker));
  assert.ok(scripts.length > 0, `${route}: no inline script contains ${marker}`);
  const window = { dataLayer: [], addEventListener() {} };
  const context = vm.createContext({ window, dataLayer: window.dataLayer, document: { addEventListener() {} } });
  for (const source of scripts) vm.runInContext(source, context);
  return window;
}

function siteContract() {
  return runInlineScripts('/', 'window.__TM_SITE_CONTRACT__ =').__TM_SITE_CONTRACT__;
}

export const checks = [
  {
    name: 'embedded site contract analytics slice matches analytics-labels.json',
    run() {
      const labels = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'src', 'data', 'site', 'analytics-labels.json'), 'utf8'));
      const got = siteContract()?.analytics;
      assert.ok(got, 'window.__TM_SITE_CONTRACT__.analytics is set');
      assert.equal(got.fingerprint, fingerprintAnalyticsLabels(labels), 'analytics fingerprint');
      assert.equal(got.eventNameCount, Object.keys(labels.eventNames).length, 'event name count');
      assert.equal(got.parameterCount, Object.keys(labels.parameters).length, 'parameter count');
    },
  },
  {
    name: 'embedded site contract locationsFingerprint matches data/locations.json roster',
    run() {
      const locDoc = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'locations.json'), 'utf8'));
      const got = siteContract()?.locationsFingerprint ?? null;
      assert.equal(got, locationsFingerprintFromRecords(locDoc.locations || []), 'locations fingerprint');
      assert.equal(typeof got, 'string');
      assert.equal(got.length, 8);
    },
  },
];
