const fs = require('node:fs');
const path = require('node:path');
const { extractHeadMetadata, readDistRouteHtml } = require('./lib/rendered-page-contract');
const check = require('./lib/check-context.cjs');

const { root } = check;
const errors = [];

const seoRoutes = check.readJson('src/data/site/seo-routes.json');
const profile = check.profile();
const baseUrl = profile.origin;
const siteCredits = {
  author: 'Ari Simon',
  designer: 'Jefferson Richardson',
  developer: 'Compatible Dev',
};

function toAbsolutePath(canonicalPath) {
  return canonicalPath === '/' ? `${baseUrl}/` : `${baseUrl}${canonicalPath}`;
}

function toAbsoluteAsset(rootRelative) {
  if (/^https?:\/\//.test(rootRelative)) return rootRelative;
  return `${baseUrl}${rootRelative}`;
}

check.requireDist('SEO output check');

let validated = 0;
for (const route of check.routes()) {
  const cp = route.canonicalPath;
  if (!check.routeBuiltForProfile(route)) continue;

  const { outFile, exists, html } = readDistRouteHtml(root, route);
  if (!exists) {
    errors.push(`missing dist file: ${outFile}`);
    continue;
  }
  const entry = seoRoutes[cp];
  if (!entry) {
    errors.push(`no seo-routes entry for ${cp}`);
    continue;
  }

  const meta = extractHeadMetadata(html);

  const expectCanon = toAbsolutePath(cp);
  const expectOg = toAbsoluteAsset(entry.ogImage);
  const expectTw = toAbsoluteAsset(entry.twitterImage || entry.ogImage);
  const expectRB = check.robotsForPath(cp);

  if (meta.title !== entry.title) errors.push(`${outFile}: title mismatch`);
  if (meta.description !== entry.description) errors.push(`${outFile}: description mismatch`);
  if (meta.author !== siteCredits.author) errors.push(`${outFile}: author metadata mismatch`);
  if (meta.designer !== siteCredits.designer) errors.push(`${outFile}: designer metadata mismatch`);
  if (meta.developer !== siteCredits.developer) errors.push(`${outFile}: developer metadata mismatch`);
  if (meta.canonical !== expectCanon) errors.push(`${outFile}: canonical mismatch (got ${meta.canonical}, expected ${expectCanon})`);
  if (meta.ogUrl !== expectCanon) errors.push(`${outFile}: og:url mismatch`);
  if (meta.ogImage !== expectOg) errors.push(`${outFile}: og:image mismatch`);
  if (meta.twitterImage !== expectTw) errors.push(`${outFile}: twitter:image mismatch`);
  if (meta.robots !== expectRB) errors.push(`${outFile}: robots mismatch (got ${meta.robots}, expected ${expectRB})`);
  validated += 1;
}

// Google cuts titles at about 60 characters and descriptions at about 160. This covers every page
// it can show, in every language. Blog posts and /c/ pages are written in the CMS, where a long
// title should not stop a release, so those only warn.
const LENGTH_LIMITS = { title: 60, description: 160 };
const warnings = [];
for (const file of fs.readdirSync(check.distDir, { recursive: true })) {
  if (!file.endsWith('.html')) continue;
  const page = extractHeadMetadata(fs.readFileSync(path.join(check.distDir, file), 'utf8'));
  if (!page.title || /noindex/.test(page.robots || '')) continue;
  for (const [field, limit] of Object.entries(LENGTH_LIMITS)) {
    const text = String(page[field] || '');
    if (text.length <= limit) continue;
    const problem = `${file}: ${field} is ${text.length} characters, over ${limit}: "${text}"`;
    (/^(?:[a-z]{2}\/)?(?:blog|c)\//.test(file) ? warnings : errors).push(problem);
  }
}
for (const warning of warnings) console.warn(`Warning: ${warning}`);

if (errors.length) {
  console.error('SEO output check failed:');
  for (const e of errors) console.error(`- ${e}`);
  process.exit(1);
}

console.log(`SEO output check passed for ${validated} ${profile.id} public routes.`);
