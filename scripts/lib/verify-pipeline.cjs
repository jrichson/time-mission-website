'use strict';

const VERIFY_STEPS = [
  ['check', []],
  // build:astro already runs check-site-profile-output, check-navigation-output
  // and check-csp-hashes as its last steps, so they are not repeated here.
  ['build:astro', []],
  ['check:best-practices', ['--', '--dist']],
  ['check:routes', ['--', '--dist']],
  ['check:links', ['--', '--dist']],
  ['check:astro-dist', []],
  ['check:analytics-output', []],
  ['check:css-bundles', []],
  ['check:payload-dist', []],
  ['check:ticket-panel-parity', []],
  ['check:seo-output', []],
  ['check:schema-output', []],
  ['check:img-alt', []],
  ['check:hreflang-cluster', []],
  ['check:tap-targets', []],
  ['check:sitemap-output', []],
  ['check:robots-ai', []],
  ['check:llms-txt', []],
  ['check:geo-answer-blocks', []],
  ['check:rsl', []],
  ['check:nap-parity', []],
  ['check:static-smoke', []],
  ['test:smoke', []],
  ['test:providers', []],
];

const VERIFY_ARTIFACT_STEPS = VERIFY_STEPS.slice(2);

const VERIFY_SUCCESS_MESSAGE = 'verify-site-output.mjs: all steps passed.';

function resolveNpmStep(step, platform = process.platform) {
  const [name, forwarded] = step;
  return {
    command: platform === 'win32' ? 'npm.cmd' : 'npm',
    args: ['run', name, ...(forwarded || [])],
  };
}

function formatNpmStep(step) {
  const resolved = resolveNpmStep(step, 'posix');
  return [resolved.command, ...resolved.args].join(' ');
}

module.exports = {
  VERIFY_STEPS,
  VERIFY_ARTIFACT_STEPS,
  VERIFY_SUCCESS_MESSAGE,
  formatNpmStep,
  resolveNpmStep,
};
