const check = require('./lib/check-context.cjs');

const errors = [];

const routesByPath = new Map(check.routes().map((r) => [r.canonicalPath, r]));

for (const loc of check.locations()) {
  if (!['open', 'coming-soon', 'temporarily-closed'].includes(loc.status)) continue;
  const expected = '/' + loc.slug;
  const route = routesByPath.get(expected);
  if (!route) {
    errors.push(`Missing route for location ${loc.id}: canonicalPath must be ${expected}`);
    continue;
  }
  if (loc.externalUrl && !loc.pagePath) {
    if (route.externalUrl !== loc.externalUrl) {
      errors.push(`External location ${loc.id}: route.externalUrl must be ${loc.externalUrl}`);
    }
    if (route.sitemap !== false) {
      errors.push(`External location ${loc.id}: route.sitemap must be false because the public page redirects off-site`);
    }
  }
  if (loc.pagePath) {
    if (loc.pagePath !== expected) {
      errors.push(`Location ${loc.id}: pagePath must match its canonical route ${expected}`);
    }
    if (route.externalUrl) {
      errors.push(`Location ${loc.id}: route.externalUrl must be empty when pagePath is configured`);
    }
    if (route.sitemap !== true) {
      errors.push(`Location ${loc.id}: route.sitemap must be true when pagePath is configured`);
    }
  }
}

if (errors.length) {
  console.error('Location route alignment failed:');
  for (const e of errors) console.error(`- ${e}`);
  process.exit(1);
}

console.log('Location route alignment passed.');
