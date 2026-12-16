# Verification Pipeline

Launch and CI should use **`npm run verify`** as the shared US quality gate. It runs a full source check pass, builds Astro static output, validates `dist/` contracts, then runs Playwright smoke tests against the built app. Cloudflare production releases use the profile deployment wrappers, which add production-only approval and immutable artifact gates before upload.

For fast iteration without a build, use **`npm run verify:sources`**. It is equivalent to **`npm run check`** and is useful for quick feedback, but it does not prove generated output or browser behavior.

## Canonical Chain

Order is fixed in `scripts/lib/verify-pipeline.cjs`. Keep the order stable because generated-output validators assume `dist/` already exists.

| Step | Command | Purpose |
| --- | --- | --- |
| 1 | `npm run check` | Source checks, site unit tests, CMS unit tests (`npm run test:cms`, the suite in `cms/tests`), route artifacts, architecture policies, analytics/consent, SEO catalogs |
| 2 | `npm run build:astro` | Sync static assets, run `astro build`, prune excluded artifacts, minify assets, bundle CSS, inject CSP hashes, then run `check:site-profile-output`, `check:navigation-output` and `check:csp-hashes` against the result |
| 3 | `npm run check:dist` | Checks of the built `dist/` (listed below) |
| 4 | `npm run test:smoke` | Playwright browser flows and visual baselines. Each test runs on desktop; tests tagged `@both` also run on a phone, `@mobile-only` only on a phone |
| 5 | `npm run test:providers` | Real-provider browser gate (see below) |

## Check Runner

`npm run check` and `npm run check:dist` both go through `scripts/run-checks.mjs`, which runs one group of checks from `scripts/lib/verify-pipeline.cjs` and prints one report. Setup steps run first; the checks then run side by side, and every check runs even when another one fails. A passing check prints one line; a failing check prints its full output, and the run ends with the list of failed checks.

- `node scripts/run-checks.mjs source --serial` runs the checks one at a time.
- `node scripts/run-checks.mjs dist --only check:seo-output,check:llms-txt` runs only those checks.
- Any single check still runs on its own with `npm run <name>`.

To add a check, add its npm script to `package.json`, add it to a group in `scripts/lib/verify-pipeline.cjs`, and list it here; `npm run check:verify-pipeline` fails until all three agree. Checks read shared data (route registry, locations, site profile, `seo-robots.json`, `dist/`) through `scripts/lib/check-context.cjs` instead of loading it themselves.

### Source checks (`npm run check`)

| Check | Covers |
| --- | --- |
| `compile:routes` | Setup: writes the route artifacts the other checks read; the run stops if it fails |
| `check:astro` | Astro and TypeScript diagnostics |
| `test:unit` | Site unit tests (Vitest) |
| `test:cms` | CMS unit tests |
| `check:locations` | Location data contracts |
| `check:group-page-i18n` | Group page translations are up to date |
| `check:components` | Required layout and ticket panel markup |
| `check:booking` | Booking architecture |
| `check:a11y` | Accessibility baseline |
| `check:links` | Internal links in source markup |
| `check:routes` | Route registry, redirects and sources |
| `check:site-data` | Navigation, footer, analytics labels and content data |
| `check:location-routes` | Every location has a matching route |
| `check:locations-architecture` | Only `js/locations.js` writes location storage keys |
| `check:component-usage` | Page shells use the shared layout and components |
| `check:site-contract` | Compiled site contract and ticket panel wiring |
| `check:verify-pipeline` | This pipeline, its scripts and this document agree |
| `check:analytics` | Analytics contract |
| `check:consent` | Consent contract |
| `check:seo-catalog` | SEO catalog covers every route |
| `check:seo-robots` | Robots rules |
| `check:mobile-performance` | Mobile performance contract (image sizes, local fonts) |
| `check:best-practices` | Best-practice rules in source (no `document.write`, no shipped source maps) |
| `check:hero-media` | Hero media contract |

### Dist checks (`npm run check:dist`)

| Check | Covers |
| --- | --- |
| `check:best-practices` (`--dist`) | Built security headers, CSP placeholder leakage, source maps, and mixed-content HTML attributes |
| `check:routes` (`--dist`) | Route registry vs built output |
| `check:links` (`--dist`) | Built internal link and asset targets |
| `check:astro-dist` | Astro dist manifest and hosting expectations |
| `check:analytics-output` | Built GTM placement |
| `check:css-bundles` | Built stylesheet bundling |
| `check:payload-dist` | Payload landing and blog-post dist artifacts when CMS origin is configured |
| `check:ticket-panel-parity` | Ticket panel markup parity vs built output |
| `check:seo-output` | Built HTML SEO metadata vs catalog |
| `check:schema-output` | JSON-LD in `dist/` |
| `check:img-alt` | Built image alt text, read from the HTML files (no browser) |
| `check:hreflang-cluster` | Hreflang cluster integrity |
| `check:tap-targets` | CSS tap-target sizing |
| `check:sitemap-output` | Generated sitemap vs routes |
| `check:robots-ai` | `robots.txt` AI crawler rules |
| `check:llms-txt` | `llms.txt` output |
| `check:geo-answer-blocks` | Visible GEO answer blocks plus primary media schema |
| `check:rsl` | RSL license file, `robots.txt` License directive, and built `_headers` license discovery |
| `check:nap-parity` | NAP / schema vs location data |
| `check:static-smoke` | Smoke checks that only read the built pages (`scripts/static-smoke/`), no browser |

Put a smoke check that only reads built HTML, headers or data files in `scripts/static-smoke/`, not in a Playwright spec. Tag a Playwright test `@both` only when its result depends on the screen size.

`npm run check` includes Vitest coverage for the Cloudflare Pages Functions form handler and source-markup assertions that prevent Netlify form attributes from returning. Runtime delivery still requires preview testing with real Pages Function secrets and inbox confirmation.

## Cloudflare Artifact Gate

`npm run deploy:pages:us` and `npm run deploy:pages:eu` run the following sequence through
`scripts/deploy-pages-profile.mjs`:

The GitHub workflow installs both the root `package-lock.json` and
`cms/package-lock.json` dependency trees because the shared source gate imports and tests
Payload CMS collection contracts and runs the CMS's own tests before building the public
artifact. The CMS tests use the root install's Vitest. Each deployment job
also installs Playwright Chromium and its system dependencies for the source and artifact
browser checks.

1. Run `npm run check` against source and deployment contracts.
2. Build the selected profile with `TM_DEPLOYMENT_BUILD=true`; EU builds require an
   EU-specific Turnstile site key while translation review records remain advisory.
3. Run `npm run verify:artifact`, including the profile-aware browser smoke matrix, and
   write `dist/data/deployment-verification.json` over the exact deployment inputs.
4. Recompute the deployment digest and reject any post-verification modification.
5. Stage `dist/`, `functions/`, `migrations/`, and a root `wrangler.toml` in a temporary
   Cloudflare Artifact workspace, then run Wrangler from that workspace without a custom
   config path.

`npm run verify:artifact:review` runs the same output checks without creating a production
stamp. Under the EU profile, Playwright selects the EU identity, localization, consent,
CSP, and shared runtime-contract suites; the US profile retains the full US venue and
commerce regression suite.

`npm run deploy:pages:eu:preview` runs the artifact checks, writes a preview-only digest
stamp, and deploys to the fixed `eu-preview` Cloudflare Pages branch. Production deployment
rejects that stamp.

## Available Scripts

- **`verify`**: full shared US quality gate.
- **`verify:sources`**: source checks only; not sufficient for launch.
- **`verify:artifact`**: deployment output gate plus immutable digest stamp.
- **`verify:artifact:review`**: deployment output review without a production stamp.
- **`deploy:pages:eu:preview`**: verified noindex Cloudflare Pages preview deployment.
- **`test:smoke`**: Playwright browser coverage.

## Single Build Owner

`npm run verify` runs **`build:astro` once** per invocation. Downstream steps consume that `dist/`; avoid duplicating `build:astro` in the same pipeline without a documented reason.

## Visual Regression

Playwright `tests/smoke/visual.spec.js` compares representative pages to committed PNG baselines under `tests/smoke/visual.spec.js-snapshots/`. Tests use the same `astro preview` server as `site.spec.js`.

After an intentional template or design change, refresh baselines in the same PR:

```bash
npm run build:astro
npx playwright test tests/smoke/visual.spec.js --update-snapshots
```

Snapshot file names include the platform. Linux CI needs matching Linux snapshot files generated on that runner or inside the pinned Playwright environment.

`npm run test:providers` runs the separate real-provider browser gate against local Pages with the actual CSP; it never submits a form or purchase. See [provider monitoring](provider-monitoring.md).
