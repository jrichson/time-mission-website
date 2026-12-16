'use strict';

/**
 * The checks `npm run check` runs (source files, unit tests, data contracts), in report order.
 * scripts/run-checks.mjs runs the setup steps first, one at a time, then the checks side by side.
 * Each entry is [npm script name, extra arguments].
 */
const SOURCE_CHECKS = {
  // compile:routes writes the route artifacts other checks read.
  setup: [['compile:routes', []]],
  checks: [
    ['check:astro', []],
    ['test:unit', []],
    ['test:cms', []],
    ['check:locations', []],
    ['check:group-page-i18n', []],
    ['check:components', []],
    ['check:booking', []],
    ['check:a11y', []],
    ['check:links', []],
    ['check:routes', []],
    ['check:site-data', []],
    ['check:location-routes', []],
    ['check:locations-architecture', []],
    ['check:component-usage', []],
    ['check:site-contract', []],
    ['check:verify-pipeline', []],
    ['check:analytics', []],
    ['check:consent', []],
    ['check:seo-catalog', []],
    ['check:seo-robots', []],
    ['check:mobile-performance', []],
    ['check:best-practices', []],
    ['check:hero-media', []],
  ],
};

/**
 * The checks of the built dist/ that `npm run check:dist` runs after build:astro. build:astro
 * already runs check-site-profile-output, check-navigation-output and check-csp-hashes as its
 * last steps, so they are not repeated here.
 */
const DIST_CHECKS = {
  setup: [],
  checks: [
    ['check:best-practices', ['--dist']],
    ['check:routes', ['--dist']],
    ['check:links', ['--dist']],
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
  ],
};

const CHECK_GROUPS = { source: SOURCE_CHECKS, dist: DIST_CHECKS };

const VERIFY_STEPS = [
  ['check', []],
  ['build:astro', []],
  ['check:dist', []],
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
  CHECK_GROUPS,
  VERIFY_STEPS,
  VERIFY_ARTIFACT_STEPS,
  VERIFY_SUCCESS_MESSAGE,
  formatNpmStep,
  resolveNpmStep,
};
