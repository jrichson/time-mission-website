const { defineConfig, devices } = require('@playwright/test');

const previewPort = Number(process.env.TM_SMOKE_PORT || 4173);
const isEuArtifact = process.env.TM_SITE_PROFILE === 'eu';

module.exports = defineConfig({
  // Tests are independent and read-only against the local build: 4 workers cut the US suite from
  // ~4.6 to ~1.5 minutes with 325/325 passing in repeated runs (2026-12-10). GitHub's macOS runners
  // have 3 cores, so CI uses 3. TM_SMOKE_WORKERS overrides both.
  workers: Number(process.env.TM_SMOKE_WORKERS) || (process.env.CI ? 3 : 4),
  testDir: './tests/smoke',
  testMatch: isEuArtifact
    ? ['**/eu-profile.spec.js', '**/csp.spec.js', '**/site-contract.spec.js', '**/navigation-context.spec.js', '**/mobile-performance.spec.js', '**/accessibility.spec.js']
    : '**/*.spec.js',
  timeout: 30_000,
  // GitHub's runners are slower and shared; one retry absorbs a slow page load there.
  retries: process.env.CI ? 1 : 0,
  expect: {
    timeout: 5_000,
  },
  use: {
    baseURL: `http://127.0.0.1:${previewPort}`,
    trace: 'retain-on-failure',
  },
  // Scoped locale URLs need the Pages request handler; Astro serves static-only previews.
  webServer: {
    command: `npx wrangler pages dev dist --port ${previewPort}`,
    url: `http://127.0.0.1:${previewPort}`,
    // A release must test its own build: never attach to a server that is already running.
    reuseExistingServer: !process.env.CI && !process.env.TM_RELEASE_COMMIT,
    timeout: 120_000,
  },
  // Every test runs once, on desktop. A test that depends on the screen size is tagged '@both'
  // and also runs on a phone; a phone-only test is tagged '@mobile-only'. Running the whole suite
  // in both projects doubled the slowest release step for tests that never look at the viewport.
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      grepInvert: /@mobile-only/,
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 5'] },
      grep: /@both|@mobile-only/,
    },
  ],
});
