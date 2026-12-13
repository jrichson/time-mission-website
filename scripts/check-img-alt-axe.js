'use strict';
/**
 * check-img-alt-axe.js
 *
 * Scans all Astro-rendered dist/ HTML files for critical/serious axe-core
 * image-accessibility violations. Reads the list of output files from
 * src/data/site/astro-rendered-output-files.json so the scan stays in sync
 * with the Astro route manifest.
 *
 * Requires: npm run build:astro first (dist/ must exist).
 * Usage: node scripts/check-img-alt-axe.js
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const net = require('node:net');

const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');

const root = path.resolve(__dirname, '..');
const manifestPath = path.join(root, 'src', 'data', 'site', 'astro-rendered-output-files.json');

// Read the output-files manifest
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const outputFiles = manifest.outputFiles;

if (!outputFiles || !outputFiles.length) {
  console.error('check-img-alt-axe: astro-rendered-output-files.json has no outputFiles');
  process.exit(1);
}

const PORT = Number(process.env.TM_SMOKE_PORT || 4173);
const BASE_URL = `http://127.0.0.1:${PORT}`;
// A release must scan its own build, so it never attaches to a server that is already running.
const mustOwnServer = Boolean(process.env.CI || process.env.TM_RELEASE_COMMIT);

// Violation IDs to check — image/video a11y rules
const TARGET_IDS = new Set([
  'image-alt',
  'image-redundant-alt',
  'role-img-alt',
  'video-caption',
  'video-description',
]);

// The WCAG 2 A/AA rules whose results this check keeps (computed once, so the scan runs nothing else).
const AXE_RULES = require('axe-core')
  .getRules(['wcag2a', 'wcag2aa'])
  .map((rule) => rule.ruleId)
  .filter((id) => isTargetedRule(id));

function isTargetedRule(id) {
  return TARGET_IDS.has(id) || id.startsWith('image-') || id.startsWith('video-');
}


// Poll until the preview server is reachable (max 30s)
async function waitForServer(maxMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    const alive = await new Promise((resolve) => {
      const sock = net.createConnection({ host: '127.0.0.1', port: PORT });
      sock.once('connect', () => { sock.destroy(); resolve(true); });
      sock.once('error', () => { sock.destroy(); resolve(false); });
    });
    if (alive) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  const errors = [];
  let serverChild = null;
  let browser = null;

  try {
    // Start preview server if not already running
    const alreadyUp = await waitForServer(1500);
    if (alreadyUp && mustOwnServer) {
      console.error(`check-img-alt-axe: port ${PORT} is already in use; stop the server on it and run again.`);
      process.exit(1);
    }
    if (!alreadyUp) {
      const isWin = process.platform === 'win32';
      serverChild = require('node:child_process').spawn(
        isWin ? 'npm.cmd' : 'npm',
        ['run', 'preview:astro', '--', '--host', '127.0.0.1', '--port', String(PORT)],
        { cwd: root, stdio: 'ignore', detached: !isWin }
      );
      const ready = await waitForServer(30_000);
      if (!ready) {
        // process.exit() bypasses the outer finally block; kill the detached
        // child here so we don't leave an orphan preview server running.
        try {
          if (process.platform === 'win32') {
            spawnSync('taskkill', ['/PID', String(serverChild.pid), '/F', '/T']);
          } else {
            process.kill(-serverChild.pid, 'SIGTERM');
          }
        } catch (_) {}
        console.error('check-img-alt-axe: preview server did not start within 30s');
        process.exit(1);
      }
    }

    browser = await chromium.launch();
    const context = await browser.newContext();

    // Scan several pages at once; each page load waits mostly on I/O, not CPU.
    async function scan(page, outputFile) {
      // Use clean URL (strip .html extension per ROUTE-01 contract)
      const cleanPath = outputFile.replace(/\.html$/, '');
      const url = `${BASE_URL}/${cleanPath}`;

      // axe only needs the DOM. Waiting for full load lets third-party scripts
      // and embeds make this local check flaky.
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20_000 });

      // Run only the rules this check reports on. Running every WCAG rule (colour contrast
      // especially) and filtering afterwards made this the slowest build step on CI.
      const results = await new AxeBuilder({ page })
        .withRules(AXE_RULES)
        .analyze();

      for (const violation of results.violations) {
        const isTargetedId = isTargetedRule(violation.id);
        const isSevere = violation.impact === 'critical' || violation.impact === 'serious';

        if (isSevere && isTargetedId) {
          for (const node of violation.nodes) {
            errors.push(
              `${url}: ${violation.id} (${violation.impact}) — ${violation.description}\n    Node: ${node.html}`
            );
          }
        }
      }
    }

    const queue = [...outputFiles];
    const workerCount = Math.max(1, Number(process.env.TM_AXE_CONCURRENCY) || 4);
    await Promise.all(Array.from({ length: Math.min(workerCount, queue.length) }, async () => {
      const page = await context.newPage();
      for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
        await scan(page, file);
      }
      await page.close();
    }));

    await context.close();
    await browser.close();
    browser = null;

  } finally {
    if (browser) {
      try { await browser.close(); } catch (_) {}
    }
    if (serverChild) {
      try {
        if (process.platform === 'win32') {
          spawnSync('taskkill', ['/PID', String(serverChild.pid), '/F', '/T']);
        } else {
          process.kill(-serverChild.pid, 'SIGTERM');
        }
      } catch (_) {}
      // `astro preview` can keep serving after its npm launcher is killed, and the browser tests
      // that run next would reuse it in place of the release-style server. Stop whatever still
      // listens on the port. (`astro preview stop` is not a stop command: it starts another server.)
      if (process.platform !== 'win32') {
        try {
          const pids = spawnSync('lsof', ['-ti', `tcp:${PORT}`, '-sTCP:LISTEN'], { encoding: 'utf8', timeout: 5_000 })
            .stdout.split(/\s+/).filter(Boolean);
          for (const pid of pids) {
            try { process.kill(Number(pid), 'SIGTERM'); } catch (_) {}
          }
        } catch (_) {}
      }
    }
  }

  if (errors.length > 0) {
    console.error('check-img-alt-axe failed:');
    for (const e of errors) console.error('- ' + e);
    process.exit(1);
  }

  console.log(`check-img-alt-axe passed for ${outputFiles.length} pages.`);
}

main().catch((err) => {
  console.error('check-img-alt-axe: unexpected error:', err.message || err);
  process.exit(1);
});
