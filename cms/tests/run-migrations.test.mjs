import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MIGRATIONS_COMPLETE, runMigrations } from '../scripts/run-migrations.mjs';

// Stands in for `payload migrate`: counts its runs, then does what the test says.
let counter;
const runs = () => fs.readFileSync(counter, 'utf8').length;
const command = (body) => [
  process.execPath,
  '-e',
  `const fs = require('node:fs'); fs.appendFileSync(${JSON.stringify(counter)}, 'x'); const run = fs.readFileSync(${JSON.stringify(counter)}, 'utf8').length; ${body}`,
];

describe('CMS start-up migrations', () => {
  let log;
  beforeEach(() => {
    counter = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cms-migrations-')), 'runs');
    log = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(path.dirname(counter), { recursive: true });
  });

  it('confirms a run that finished', async () => {
    expect(await runMigrations(command("console.log('[05:54:39] \\x1b[32mINFO\\x1b[39m: \\x1b[36mDone.\\x1b[39m')"))).toBe(0);
    expect(runs()).toBe(1);
    expect(log).toHaveBeenCalledWith(MIGRATIONS_COMPLETE);
  });

  it('tries again when the command exits 0 without running', async () => {
    expect(await runMigrations(command("if (run === 2) console.log('INFO: Done.')"))).toBe(0);
    expect(runs()).toBe(2);
  });

  it('starts the CMS without confirming when the migrations never run', async () => {
    expect(await runMigrations(command(''))).toBe(0);
    expect(runs()).toBe(3);
    expect(log).not.toHaveBeenCalledWith(MIGRATIONS_COMPLETE);
  });

  it('does not retry a migration that failed', async () => {
    expect(await runMigrations(command('process.exit(7)'))).toBe(7);
    expect(runs()).toBe(1);
  });

  it('runs before the CMS starts', () => {
    const { scripts } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(scripts.start).toBe('node scripts/run-migrations.mjs && next start');
  });
});
