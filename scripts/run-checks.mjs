#!/usr/bin/env node
/**
 * Runs one group of checks from scripts/lib/verify-pipeline.cjs and prints one report.
 *
 *   node scripts/run-checks.mjs source   # what `npm run check` runs
 *   node scripts/run-checks.mjs dist     # what `npm run check:dist` runs, after build:astro
 *
 * Options:
 *   --serial      run the checks one at a time (easier to read while debugging)
 *   --only a,b    run only the named checks (npm script names), plus the group's setup steps
 *
 * Setup steps run first, one at a time, and stop the run if they fail. The checks then run
 * side by side, each as its own process, and every check runs even when another fails. Each
 * check's output is printed in list order once it finishes: one line when it passes, the full
 * output when it fails. The exit code is 1 when any check failed.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { CHECK_GROUPS } = require('./lib/verify-pipeline.cjs');

function usage(message) {
  console.error(message);
  console.error(`Usage: node scripts/run-checks.mjs <${Object.keys(CHECK_GROUPS).join('|')}> [--serial] [--only a,b]`);
  process.exit(2);
}

const argv = process.argv.slice(2);
const groupName = argv.find((arg) => !arg.startsWith('--') && argv[argv.indexOf(arg) - 1] !== '--only');
const group = CHECK_GROUPS[groupName];
if (!group) usage(groupName ? `Unknown check group "${groupName}".` : 'Name a check group.');
const serial = argv.includes('--serial');
const onlyAt = argv.indexOf('--only');
const only = onlyAt === -1 ? null : new Set(String(argv[onlyAt + 1] || '').split(',').filter(Boolean));

const scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts;
const checks = only ? group.checks.filter(([name]) => only.has(name)) : group.checks;
if (only) {
  const unknown = [...only].filter((name) => !group.checks.some(([check]) => check === name));
  if (unknown.length) usage(`Not in the ${groupName} group: ${unknown.join(', ')}`);
}
for (const [name] of [...group.setup, ...checks]) {
  if (!scripts[name]) usage(`package.json has no "${name}" script.`);
}

const quote = (arg) => (/^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, "'\\''")}'`);

// Same environment `npm run` gives a script: the package's binaries on PATH.
const env = {
  ...process.env,
  PATH: [path.join(root, 'node_modules', '.bin'), process.env.PATH].join(path.delimiter),
  ...(process.stdout.isTTY && !process.env.NO_COLOR ? { FORCE_COLOR: process.env.FORCE_COLOR || '1' } : {}),
};

/** Runs one npm script's command directly (no npm process) and collects its output. */
function runStep([name, args]) {
  const command = [scripts[name], ...args.map(quote)].join(' ');
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(command, { cwd: root, env, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('error', (error) => { output += `${error.message}\n`; });
    child.on('close', (code, signal) => {
      resolve({
        name,
        args,
        ok: code === 0,
        exit: signal ? `signal ${signal}` : `exit code ${code}`,
        seconds: (Date.now() - started) / 1000,
        output,
      });
    });
  });
}

const label = ([name, args]) => [name, ...args].join(' ');

function lastLine(output) {
  // Strip colour codes so the summary line stays short and plain.
  const lines = output.replace(/\u001b\[[0-9;]*m/g, '').split('\n').map((line) => line.trim()).filter(Boolean);
  return lines.at(-1) || '';
}

function report(result) {
  const name = label([result.name, result.args]);
  const time = `${result.seconds.toFixed(1)}s`;
  if (result.ok) {
    console.log(`✓ ${name} (${time})  ${lastLine(result.output)}`);
    return;
  }
  console.log(`✗ ${name} (${time}, ${result.exit})`);
  const output = result.output.trimEnd();
  if (output) console.log(output.replace(/^/gm, '    '));
}

const started = Date.now();

for (const step of group.setup) {
  const result = await runStep(step);
  report(result);
  if (!result.ok) {
    console.log(`\nStopped: setup step ${label(step)} failed, and the checks need it.`);
    process.exit(1);
  }
}

// Start checks up to the concurrency limit; print each in list order once it and every
// check before it have finished.
const limit = serial ? 1 : Math.max(1, os.availableParallelism());
const results = new Array(checks.length);
let nextToStart = 0;
let nextToPrint = 0;

await new Promise((resolve) => {
  if (!checks.length) return resolve();
  let running = 0;
  const startMore = () => {
    while (running < limit && nextToStart < checks.length) {
      const index = nextToStart++;
      running++;
      runStep(checks[index]).then((result) => {
        running--;
        results[index] = result;
        while (nextToPrint < checks.length && results[nextToPrint]) report(results[nextToPrint++]);
        if (nextToPrint === checks.length) resolve();
        else startMore();
      });
    }
  };
  startMore();
});

const failed = results.filter((result) => !result.ok);
const total = group.setup.length + checks.length;
const seconds = ((Date.now() - started) / 1000).toFixed(1);
console.log('');
if (failed.length) {
  console.log(`${groupName} checks: ${failed.length} of ${total} failed in ${seconds}s: ${failed.map((result) => label([result.name, result.args])).join(', ')}`);
  process.exit(1);
}
console.log(`${groupName} checks: all ${total} passed in ${seconds}s.`);
