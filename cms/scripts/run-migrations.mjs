/**
 * Runs the database migrations before the CMS starts, and proves they ran.
 *
 * `payload migrate` can exit with code 0 without doing anything (2026-11-02 and
 * 2026-12-27): the CMS then starts on old data and the release publishes it. A real run
 * always logs "Done.", even with nothing to migrate, so a run without it is tried again.
 * Migrations already applied are skipped on a retry. If no run is confirmed the CMS still
 * starts, so this check can't take it offline, and scripts/release.mjs stops the release.
 */
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

// scripts/release.mjs waits for this line in the deployment log before it builds the sites.
export const MIGRATIONS_COMPLETE = '[cms-migrations] complete';

const ATTEMPTS = 3;

function run([command, ...args]) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['inherit', 'pipe', 'pipe'] });
    let output = '';
    for (const [stream, target] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
      stream.on('data', (chunk) => {
        output += chunk;
        target.write(chunk);
      });
    }
    child.on('error', reject);
    child.on('close', (code) => resolve({ code: code ?? 1, output }));
  });
}

export async function runMigrations(command = ['npm', 'run', 'migrate']) {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const { code, output } = await run(command);
    // A reported failure is a broken migration; running it again would not help.
    if (code !== 0) return code;
    // Payload colours its log, so the line ends in an escape code.
    if (/\bDone\.\s*$/m.test(stripVTControlCharacters(output))) {
      console.log(MIGRATIONS_COMPLETE);
      return 0;
    }
    console.error(`[cms-migrations] attempt ${attempt} of ${ATTEMPTS} exited without running`);
  }
  console.error('[cms-migrations] NOT confirmed; starting the CMS without it');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runMigrations();
}
