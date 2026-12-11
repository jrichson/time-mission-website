const fs = require('node:fs');
const path = require('node:path');
const { loadAstroRenderedOutputFilesSet } = require('./lib/load-astro-rendered-output-files.cjs');
const {
  extractHeadMetadata,
  extractLdScripts,
  findNodesByType,
  typesInGraph,
} = require('./lib/rendered-page-contract');
const {
  isInternalLocation,
  localizedOutputFile,
  routeServesProfile,
  resolveSiteProfile,
} = require('../config/site-profiles.mjs');

const root = path.resolve(__dirname, '..');
const errors = [];

function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
}

/** Subset of Astro-rendered routes: excludes pages without mandatory JSON-LD (e.g. thank-you). */
const SCHEMA_CHECK_OUTPUT_FILES = new Set(
  [...loadAstroRenderedOutputFilesSet(root)].filter((f) => f !== 'contact-thank-you.html'),
);

const routesData = loadJson('src/data/routes.json');
const locationsDoc = loadJson(fs.existsSync(path.join(root, 'public/data/locations.json')) ? 'public/data/locations.json' : 'data/locations.json');
const orgSeed = loadJson('src/data/site/seo-organization.json');
const profile = resolveSiteProfile(process.env);

const distDir = path.join(root, 'dist');
if (!fs.existsSync(distDir)) {
  console.error('dist/ missing — run npm run build:astro first');
  process.exit(1);
}

function hasTimezoneQualifiedDatetime(value) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value);
}

function assertOrg(graph) {
  const orgs = findNodesByType(graph, 'Organization');
  if (orgs.length !== 1) {
    errors.push('expected exactly one Organization');
    return null;
  }
  const o = orgs[0];
  if (o['@id'] !== orgSeed['@id']) {
    errors.push(`Organization @id mismatch: ${o['@id']}`);
  }
  return o;
}

function assertProfileUrl(outFile, label, value) {
  if (typeof value !== 'string' || !value.startsWith(profile.origin)) {
    errors.push(`${outFile}: ${label} must use ${profile.origin}`);
  }
}

function schemaClockTime(time) {
  return time === '00:00' ? '23:59' : time;
}

function assertGeoMatches(outFile, label, emitted, sourceGeo) {
  if (!sourceGeo) {
    errors.push(`${outFile}: source geo missing for ${label}`);
    return;
  }
  if (emitted?.['@type'] !== 'GeoCoordinates') {
    errors.push(`${outFile}: missing GeoCoordinates for ${label}`);
    return;
  }
  if (emitted.latitude !== sourceGeo.latitude) {
    errors.push(`${outFile}: geo.latitude mismatch for ${label}`);
  }
  if (emitted.longitude !== sourceGeo.longitude) {
    errors.push(`${outFile}: geo.longitude mismatch for ${label}`);
  }
}

const { decodeFaqText: decodeText, visibleFaqEntries } = require('./lib/visible-faq.mjs');

/**
 * FAQPage is for AI engines (Google shows no FAQ rich result for this kind of site), so the
 * one rule that matters is that it says exactly what the page shows, in every language.
 */
function assertFaqMatchesPage(outFile, html, graph) {
  const faqPages = findNodesByType(graph, 'FAQPage');
  if (faqPages.length !== 1) {
    errors.push(`${outFile}: expected one FAQPage, found ${faqPages.length}`);
    return;
  }
  const visible = visibleFaqEntries(html);
  const marked = (faqPages[0].mainEntity || []).map((question) => ({
    q: decodeText(question.name),
    a: decodeText(question.acceptedAnswer?.text),
  }));
  if (visible.length === 0) errors.push(`${outFile}: FAQPage on a page with no visible questions`);
  if (marked.length !== visible.length) {
    errors.push(`${outFile}: FAQPage has ${marked.length} questions, the page shows ${visible.length}`);
    return;
  }
  marked.forEach((entry, index) => {
    if (entry.q !== visible[index].q) errors.push(`${outFile}: FAQPage question ${index + 1} differs from the page: ${JSON.stringify(entry.q)}`);
    if (entry.a !== visible[index].a) errors.push(`${outFile}: FAQPage answer ${index + 1} differs from the page`);
  });
}

function localizedGraphs(route) {
  if (!profile.localizedRoutes) return [];
  return profile.locales
    .filter((locale) => locale !== profile.defaultLocale)
    .map((locale) => {
      const file = localizedOutputFile(route, locale, profile);
      const filePath = path.join(distDir, ...file.split('/'));
      if (!fs.existsSync(filePath)) return null;
      const html = fs.readFileSync(filePath, 'utf8');
      const block = extractLdScripts(html).find((b) => b.includes('"@graph"'));
      return block ? { file, html, graph: JSON.parse(block) } : null;
    })
    .filter(Boolean);
}

let checkedFaqPages = 0;

const schemaRoutes = routesData.routes.filter((route) => {
  if (!SCHEMA_CHECK_OUTPUT_FILES.has(route.outputFile.replace(/^\//, ''))) return false;
  const location = (locationsDoc.locations || []).find(({ slug, id }) => {
    const locationPath = `/${slug || id}`;
    return route.canonicalPath === locationPath
      || route.canonicalPath.startsWith(`${locationPath}/`);
  });
  if (!routeServesProfile(route, profile)) return false;
  return !location || isInternalLocation(location, profile);
});

// Venue group pages are built from public/data/local-group-pages.json, not routes.json.
const { readLocalGroupPages } = require('./lib/local-group-pages.mjs');
for (const entry of readLocalGroupPages()) {
  const outputFile = `${String(entry.path).replace(/^\//, '')}.html`;
  if (fs.existsSync(path.join(distDir, outputFile))) {
    schemaRoutes.push({ canonicalPath: entry.path, outputFile, localGroupPage: true });
  }
}

for (const route of schemaRoutes) {
  const cp = route.canonicalPath;
  const outFile = route.outputFile.replace(/^\//, '');
  const html = fs.readFileSync(path.join(distDir, outFile), 'utf8');
  const blocks = extractLdScripts(html);
  if (blocks.length === 0) {
    errors.push(`${outFile}: no application/ld+json blocks`);
    continue;
  }
  const graphBlock = blocks.find((b) => b.includes('"@graph"')) || blocks[0];
  let graph;
  try {
    graph = JSON.parse(graphBlock);
  } catch (e) {
    errors.push(`${outFile}: JSON.parse failed — ${e.message}`);
    continue;
  }

  const { ok, types } = typesInGraph(graph);
  if (!ok) {
    errors.push(`${outFile}: invalid @graph shape`);
    continue;
  }

  assertOrg(graph);
  const has = (t) => types.includes(t);

  for (const breadcrumb of findNodesByType(graph, 'BreadcrumbList')) {
    for (const item of breadcrumb.itemListElement || []) {
      assertProfileUrl(outFile, 'BreadcrumbList item', item.item);
    }
  }
  for (const business of findNodesByType(graph, 'EntertainmentBusiness')) {
    assertProfileUrl(outFile, 'EntertainmentBusiness @id', business['@id']);
    assertProfileUrl(outFile, 'EntertainmentBusiness url', business.url);
  }
  for (const service of findNodesByType(graph, 'Service')) {
    assertProfileUrl(outFile, 'Service @id', service['@id']);
    assertProfileUrl(outFile, 'Service url', service.url);
  }
  for (const website of findNodesByType(graph, 'WebSite')) {
    assertProfileUrl(outFile, 'WebSite @id', website['@id']);
    assertProfileUrl(outFile, 'WebSite url', website.url);
    if (website.contributor?.['@id'] !== 'https://compatible.dev/#organization') {
      errors.push(`${outFile}: WebSite contributor must reference Compatible Dev`);
    }
    if (website.creditText !== 'Website development by Compatible Dev') {
      errors.push(`${outFile}: WebSite creditText mismatch`);
    }
  }
  for (const image of findNodesByType(graph, 'ImageObject')) {
    assertProfileUrl(outFile, 'ImageObject @id', image['@id']);
  }
  for (const video of findNodesByType(graph, 'VideoObject')) {
    assertProfileUrl(outFile, 'VideoObject @id', video['@id']);
  }

  // FAQPage belongs on /faq and on venue pages whose FAQ block is rendered from data.
  const pageLocation = (locationsDoc.locations || []).find((l) => cp === `/${l.slug}`);
  // Venue group pages (/<venue>/groups...) list the questions they show, with local answers, as FAQPage too.
  const localGroupPage = route.localGroupPage === true;
  const faqRequired =
    cp === '/faq' || (localGroupPage && html.includes('class="faq-answer-content"')) || (pageLocation?.region === 'us' && html.includes('class="mini-faq-q"'));
  if (has('FAQPage') && cp !== '/faq' && !pageLocation && !localGroupPage) {
    errors.push(`${outFile}: FAQPage is only expected on /faq, venue pages and local group pages`);
  } else if (has('FAQPage') || faqRequired) {
    assertFaqMatchesPage(outFile, html, graph);
    for (const localized of localizedGraphs(route)) assertFaqMatchesPage(localized.file, localized.html, localized.graph);
    checkedFaqPages += 1;
  }

  if (cp === '/' || cp === '/about') {
    if (has('BreadcrumbList')) errors.push(`${outFile}: home/about should not emit BreadcrumbList`);
    if (has('EntertainmentBusiness')) errors.push(`${outFile}: unexpected EntertainmentBusiness`);
    if (types.filter((t) => t === 'Organization').length !== 1) errors.push(`${outFile}: expected Organization only`);
  }
  if (cp === '/') {
    if (!has('ImageObject')) errors.push(`${outFile}: missing ImageObject for primary hero media`);
    for (const video of findNodesByType(graph, 'VideoObject')) {
      if (typeof video.uploadDate !== 'string' || !video.uploadDate.trim()) {
        errors.push(`${outFile}: VideoObject missing uploadDate`);
      } else if (!hasTimezoneQualifiedDatetime(video.uploadDate)) {
        errors.push(`${outFile}: VideoObject uploadDate must include full datetime and timezone`);
      }
    }
  }
  if (cp === '/about') {
    if (has('ImageObject') || has('VideoObject')) {
      errors.push(`${outFile}: about page should not emit homepage media schema`);
    }
  }

  // Pages that must emit BreadcrumbList (legal pages + nav pages with breadcrumb schema)
  const BREADCRUMB_REQUIRED_PATHS = new Set([
    '/contact',
    '/locations',
    '/privacy',
    '/terms',
    '/code-of-conduct',
    '/licensing',
    '/cookies',
    '/accessibility',
    '/waiver',
  ]);
  if (BREADCRUMB_REQUIRED_PATHS.has(cp)) {
    if (!has('BreadcrumbList')) errors.push(`${outFile}: missing BreadcrumbList`);
    if (has('EntertainmentBusiness')) errors.push(`${outFile}: unexpected EntertainmentBusiness`);
  }

  /**
   * Group event landing pages (/groups/<type>) carry Service schema on top
   * of Organization + BreadcrumbList. Their visible FAQs carry no FAQPage
   * markup; only /faq and venue pages do.
   */
  const GROUP_EVENT_PATHS = new Set([
    '/groups/birthdays',
    '/groups/corporate',
    '/groups/private-events',
    '/groups/holidays',
    '/groups/field-trips',
    '/groups/bachelor-ette',
    '/groups/team-building',
    '/groups/youth-groups',
    '/groups/family-gatherings',
    '/groups/date-night',
    '/groups/bus-tours',
  ]);
  if (GROUP_EVENT_PATHS.has(cp)) {
    if (!has('BreadcrumbList')) errors.push(`${outFile}: missing BreadcrumbList`);
    if (!has('Service')) errors.push(`${outFile}: missing Service node`);
    if (has('EntertainmentBusiness')) errors.push(`${outFile}: unexpected EntertainmentBusiness on group page`);
  }

  if (cp === '/faq') {
    if (has('EntertainmentBusiness')) errors.push(`${outFile}: unexpected EntertainmentBusiness`);
  }

  if (cp === '/philadelphia') {
    const loc = locationsDoc.locations.find((l) => l.slug === 'philadelphia');
    if (!loc) errors.push('philadelphia missing from data/locations.json');
    if (!has('BreadcrumbList')) errors.push(`${outFile}: missing BreadcrumbList`);
    const biz = findNodesByType(graph, 'EntertainmentBusiness');
    const expectBiz = loc.status === 'open' && loc.localBusinessSchemaEligible === true;
    if (!expectBiz) {
      if (biz.length !== 0) errors.push(`${outFile}: unexpected EntertainmentBusiness`);
    } else if (biz.length !== 1) {
      errors.push(`${outFile}: expected one EntertainmentBusiness`);
    } else {
      const b = biz[0];
      const expectStreet = [loc.address.line1, loc.address.line2].filter(Boolean).join(', ');
      if (b.address?.streetAddress !== expectStreet) errors.push(`${outFile}: streetAddress mismatch`);
      if (b.address?.addressLocality !== loc.address.city) errors.push(`${outFile}: city mismatch`);
      if (b.address?.postalCode !== loc.address.zip) errors.push(`${outFile}: zip mismatch`);
      if (b.address?.addressCountry !== loc.countryCode) errors.push(`${outFile}: country code mismatch`);
      if (b.telephone !== loc.phoneE164) errors.push(`${outFile}: telephone should use E.164 phoneE164`);
      if (b.hasMap !== loc.mapUrl) errors.push(`${outFile}: hasMap should match mapUrl`);
      assertGeoMatches(outFile, 'philadelphia', b.geo, loc.geo);
      if (b.parentOrganization?.['@id'] !== orgSeed['@id']) errors.push(`${outFile}: parentOrganization should point to Organization`);
      const hours = b.openingHoursSpecification;
      if (!Array.isArray(hours) || hours.length !== 7) {
        errors.push(`${outFile}: expected 7 openingHoursSpecification entries`);
      } else if (hours.some((h) => h.opens === '00:00' || h.closes === '00:00')) {
        errors.push(`${outFile}: openingHoursSpecification should normalize 00:00 to 23:59`);
      }
    }
  }

  // Open schema-eligible locations must preserve brand naming and optional alternate names.
  const openLocationSlugs = locationsDoc.locations
    .filter((l) => l.status === 'open' && l.localBusinessSchemaEligible === true)
    .map((l) => l.slug);
  const slugFromCp = cp.replace(/^\//, '');
  if (openLocationSlugs.includes(slugFromCp)) {
    const sourceLoc = locationsDoc.locations.find((l) => l.slug === slugFromCp);
    const biz = findNodesByType(graph, 'EntertainmentBusiness');
    if (biz.length !== 1) {
      errors.push(`${outFile}: expected one EntertainmentBusiness for open location ${slugFromCp}`);
    } else {
      const b = biz[0];
      if (typeof b.name !== 'string' || !b.name.trim()) {
        errors.push(`${outFile}: EntertainmentBusiness.name missing or empty for ${slugFromCp}`);
      } else if (!b.name.startsWith('Time Mission ')) {
        errors.push(`${outFile}: EntertainmentBusiness.name '${b.name}' must start with 'Time Mission ' (slug=${slugFromCp})`);
      }
      if ('alternateName' in b) {
        if (typeof b.alternateName !== 'string' || !b.alternateName.trim()) {
          errors.push(`${outFile}: EntertainmentBusiness.alternateName present but not a non-empty string (slug=${slugFromCp})`);
        }
      }
      if (sourceLoc && typeof sourceLoc.alternateName === 'string' && sourceLoc.alternateName.trim()) {
        if (b.alternateName !== sourceLoc.alternateName) {
          errors.push(`${outFile}: alternateName drift — emitted='${b.alternateName}' source='${sourceLoc.alternateName}' (slug=${slugFromCp})`);
        }
      }
      if (sourceLoc?.countryCode && b.address?.addressCountry !== sourceLoc.countryCode) {
        errors.push(`${outFile}: addressCountry should use ISO countryCode for ${slugFromCp}`);
      }
      if (sourceLoc?.phoneE164 && b.telephone !== sourceLoc.phoneE164) {
        errors.push(`${outFile}: telephone should use phoneE164 for ${slugFromCp}`);
      }
      if (sourceLoc?.mapUrl && b.hasMap !== sourceLoc.mapUrl) {
        errors.push(`${outFile}: hasMap should match mapUrl for ${slugFromCp}`);
      }
      assertGeoMatches(outFile, slugFromCp, b.geo, sourceLoc?.geo);
      const expectedSameAs = sourceLoc?.googleMapsUrl ? [sourceLoc.googleMapsUrl] : undefined;
      if (JSON.stringify(b.sameAs) !== JSON.stringify(expectedSameAs)) {
        errors.push(`${outFile}: sameAs should be the venue's Google profile link and nothing else for ${slugFromCp}`);
      }
      const expectedContainer = sourceLoc?.containedIn ?? sourceLoc?.localFacts?.containedIn;
      if (b.containedInPlace?.name !== expectedContainer) {
        errors.push(`${outFile}: containedInPlace should name ${expectedContainer ?? 'nothing'} for ${slugFromCp}`);
      }
      if (b.parentOrganization?.['@id'] !== orgSeed['@id']) {
        errors.push(`${outFile}: parentOrganization should point to Organization for ${slugFromCp}`);
      }
      const expectedHours = Object.entries(sourceLoc.hours || {}).filter(
        ([, h]) => h && typeof h.open === 'string' && typeof h.close === 'string',
      );
      const gotHours = Array.isArray(b.openingHoursSpecification) ? b.openingHoursSpecification : [];
      for (let i = 0; i < expectedHours.length; i += 1) {
        const [, sourceHours] = expectedHours[i];
        const emitted = gotHours[i];
        if (emitted?.opens !== schemaClockTime(sourceHours.open) || emitted?.closes !== schemaClockTime(sourceHours.close)) {
          errors.push(`${outFile}: normalized hours mismatch at index ${i} for ${slugFromCp}`);
        }
      }
    }
  }
}

const blogDistDir = path.join(distDir, 'blog');
let checkedArticleRoutes = 0;
if (fs.existsSync(blogDistDir)) {
  for (const entry of fs.readdirSync(blogDistDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.html')) continue;

    const outFile = `blog/${entry.name}`;
    const html = fs.readFileSync(path.join(blogDistDir, entry.name), 'utf8');
    if (!html.includes('class="tm-blog-article"')) continue;

    checkedArticleRoutes += 1;
    const blocks = extractLdScripts(html);
    const graphBlock = blocks.find((block) => block.includes('"@graph"'));
    if (!graphBlock) {
      errors.push(`${outFile}: missing Article JSON-LD graph`);
      continue;
    }

    let graph;
    try {
      graph = JSON.parse(graphBlock);
    } catch (error) {
      errors.push(`${outFile}: Article JSON-LD parse failed — ${error.message}`);
      continue;
    }

    const expectedType = html.includes('tm-press-article-page') ? 'NewsArticle' : 'Article';
    const articles = findNodesByType(graph, expectedType);
    if (articles.length !== 1) {
      errors.push(`${outFile}: expected exactly one ${expectedType}`);
      continue;
    }

    const article = articles[0];
    const head = extractHeadMetadata(html);
    if (!article.headline || !article.description || !article.image || !article.datePublished) {
      errors.push(`${outFile}: ${expectedType} missing headline, description, image, or datePublished`);
    }
    if (article.url !== head.canonical || article.mainEntityOfPage?.['@id'] !== head.canonical) {
      errors.push(`${outFile}: ${expectedType} URL fields must match the canonical URL`);
    }
    if (article.author?.['@id'] !== orgSeed['@id'] || article.publisher?.['@id'] !== orgSeed['@id']) {
      errors.push(`${outFile}: ${expectedType} author and publisher must reference Time Mission`);
    }
    if (!findNodesByType(graph, 'BreadcrumbList').length) {
      errors.push(`${outFile}: ${expectedType} page missing BreadcrumbList`);
    }
  }
}

if (errors.length) {
  console.error('Schema output check failed:');
  for (const e of errors) console.error(`- ${e}`);
  process.exit(1);
}

console.log(
  `Schema output check passed for ${schemaRoutes.length} Astro-rendered routes, ${checkedArticleRoutes} article routes and ${checkedFaqPages} FAQ pages.`,
);
