#!/usr/bin/env node
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  isInternalLocation,
  localizedOutputFile,
  localizedPath,
  resolveSiteProfile,
  routeServesProfile,
} from '../config/site-profiles.mjs';
import {
  compileRegionalHtmlRoutes,
  translationPath,
  hreflangAlternates,
  localeHtmlLang,
  locationForCanonicalPath,
} from './lib/regional-html-routes.mjs';
import pageI18n from '../src/data/site/page-i18n.json' with { type: 'json' };
import {
  effectivePageTranslation,
  localizePageCopy,
  normalizePageCopy,
  pageTranslationsFor,
  preservedSourceTermsFor,
} from './lib/page-i18n.mjs';
import { localizeHoursCopy } from './lib/hours-copy.mjs';
import { faqPageFromVisible } from './lib/visible-faq.mjs';
import { factTranslations, localizeFactCopy } from './lib/local-facts.mjs';
import { groupPageTranslations, readLocalGroupPages } from './lib/local-group-pages.mjs';
import { routeRegistry } from '../src/lib/route-registry.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const profile = resolveSiteProfile(process.env);
const routesDocument = routeRegistry;
const locationsDocument = JSON.parse(fs.readFileSync(path.join(root, 'data/locations.json'), 'utf8'));
const i18n = JSON.parse(fs.readFileSync(path.join(root, 'src/data/site/i18n.json'), 'utf8'));
const locations = Array.isArray(locationsDocument.locations) ? locationsDocument.locations : [];
// Hours copy (from the CMS) with no translation, by locale; reported after the build.
const untranslatedHoursCopy = new Map();
const untranslatedFactCopy = new Map();

// Local facts come from the CMS through public/data/locations.json, written at the
// start of the build. Labels, questions and translated facts for each locale.
function mergedLocations() {
  const merged = path.join(root, 'public', 'data', 'locations.json');
  try {
    const document = JSON.parse(fs.readFileSync(merged, 'utf8'));
    return Array.isArray(document.locations) ? document.locations : locations;
  } catch {
    return locations;
  }
}
const factLocations = mergedLocations();
const factMaps = new Map();
// Local group pages: the CMS text and the labels around it, from the file written
// at the start of the build. Merged into the same map as the local facts.
const groupPageEntries = readLocalGroupPages();
function factMapFor(locale) {
  if (!factMaps.has(locale)) {
    factMaps.set(
      locale,
      new Map([
        ...factTranslations(factLocations, locale).map,
        ...groupPageTranslations(groupPageEntries, factLocations, locale).map,
      ]),
    );
  }
  return factMaps.get(locale);
}

/**
 * Facts and local group page text: the CMS translation, otherwise the page
 * translation catalog for this route. The structured data uses the same order
 * (localizeStructuredData), so the FAQ markup always says what the page shows.
 */
function factLookupFor(locale, canonicalPath) {
  const facts = factMapFor(locale);
  const context = { canonicalPath, profileId: profile.id };
  const translations = pageTranslationsFor(pageI18n, locale, context);
  const preservedSourceTerms = preservedSourceTermsFor(pageI18n, locale, context);
  return {
    size: facts.size + 1,
    get(source) {
      const fromFacts = facts.get(source);
      if (fromFacts) return fromFacts;
      const translated = effectivePageTranslation(translations, preservedSourceTerms, source);
      return typeof translated === 'string' && translated.trim() ? translated : undefined;
    },
  };
}

function htmlEscape(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function routeOutputPath(route) {
  return path.join(distDir, String(route.outputFile || '').replace(/^\/+/, ''));
}

function routeIsIncluded(route) {
  if (!routeServesProfile(route, profile)) return false;
  const location = locationForCanonicalPath(route.canonicalPath, locations);
  return !location || isInternalLocation(location, profile);
}

// Routes limited to the other site are built by Astro anyway; drop them and redirect there.
function otherSiteRoutes() {
  return (routesDocument.routes || []).filter((route) => !routeServesProfile(route, profile));
}

function replaceTranslatedAttributes(html, translations) {
  return html.replace(/<[^>]+>/g, (tag) => {
    let rendered = tag;
    for (const attr of ['aria-label', 'alt', 'placeholder', 'title', 'value']) {
      const marker = new RegExp(`\\sdata-i18n-${attr}=(["'])([^"']+)\\1`);
      const match = rendered.match(marker);
      const translated = match && translations[match[2]];
      if (typeof translated !== 'string') continue;
      const escaped = htmlEscape(translated);
      const current = new RegExp(`\\s${attr}=(["'])[^"']*\\1`);
      rendered = current.test(rendered)
        ? rendered.replace(current, ` ${attr}="${escaped}"`)
        : rendered.replace(/>$/, ` ${attr}="${escaped}">`);
    }
    return rendered;
  });
}

function replaceTranslatedElements(html, translations) {
  let rendered = html;
  for (const [key, value] of Object.entries(translations)) {
    if (typeof value !== 'string') continue;
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const richPattern = new RegExp(
      `(<([a-z][\\w:-]*)\\b[^>]*\\sdata-i18n-html=(["'])${escapedKey}\\3[^>]*>)([\\s\\S]*?)(<\\/\\2>)`,
      'gi',
    );
    // Function replacements: a translation containing "$1" (e.g. "$15 per ticket") must not be read as a group reference.
    const richHtml = sanitizeTranslatedHtml(value);
    rendered = rendered.replace(richPattern, (_match, open, _tag, _quote, _body, close) => `${open}${richHtml}${close}`);

    const textPattern = new RegExp(
      `(<([a-z][\\w:-]*)\\b[^>]*\\sdata-i18n=(["'])${escapedKey}\\3[^>]*>)([\\s\\S]*?)(<\\/\\2>)`,
      'gi',
    );
    const textHtml = htmlEscape(value);
    rendered = rendered.replace(textPattern, (_match, open, _tag, _quote, _body, close) => `${open}${textHtml}${close}`);
  }

  const statusPattern = /(<([a-z][\w:-]*)\b[^>]*\sdata-i18n-status=(["'])([^"']+)\3[^>]*>)([\s\S]*?)(<\/\2>)/gi;
  rendered = rendered.replace(statusPattern, (full, open, _tag, _quote, key, body, close) => {
    const translated = translations[key];
    if (typeof translated !== 'string') return full;
    const base = body.replace(/\s*\([^()]*\)\s*$/, '');
    return `${open}${base} (${htmlEscape(translated)})${close}`;
  });

  return replaceTranslatedAttributes(rendered, translations);
}

function sanitizeTranslatedHtml(value) {
  return String(value || '').replace(/<[^>]*>/g, (tag) => {
    if (/^<\/?strong>$|^<span>$/i.test(tag)) return tag.toLowerCase();
    if (/^<span class="(?:copy-emphasis|highlight)">$/i.test(tag)) return tag.toLowerCase();
    if (/^<\/span>$/i.test(tag)) return '</span>';
    return '';
  });
}

function prefixInternalLinks(html, locale) {
  if (locale === profile.defaultLocale) return html;
  const excluded = /^(?:_astro|api|assets|css|data|fonts|js)(?:\/|$)/;
  return html.replace(/\b(href|action)="\/(?!\/)([^"]*)"/g, (full, attr, rest) => {
    const pathPart = rest.split(/[?#]/, 1)[0];
    if (excluded.test(pathPart) || profile.locales.includes(pathPart.split('/')[0])) return full;
    const value = rest ? `/${locale}/${rest}` : `/${locale}`;
    return `${attr}="${value.replace(/\/{2,}/g, '/')}"`;
  });
}

// FAQ markup has to say what the localized page shows, so questions and answers go
// through the same page translations as the visible FAQ block.
const TRANSLATED_FAQ_FIELDS = { Question: 'name', Answer: 'text' };

function localizeStructuredData(html, locale, canonicalPath) {
  if (locale === profile.defaultLocale) return html;
  const excluded = /^(?:assets|css|data|fonts|js)(?:\/|$)/;
  const context = { canonicalPath, profileId: profile.id };
  const translations = pageTranslationsFor(pageI18n, locale, context);
  const preservedSourceTerms = preservedSourceTermsFor(pageI18n, locale, context);
  const facts = factMapFor(locale);
  // A venue group page can answer one question with two facts side by side; the page
  // translates each, so the markup does too.
  const factsLongestFirst = [...facts.entries()].sort(([a], [b]) => b.length - a.length);
  const fromFactParts = (text) => {
    let out = text;
    for (const [english, translated] of factsLongestFirst) {
      if (english.length > 20 && out.includes(english)) out = out.split(english).join(translated);
    }
    return out !== text ? out : null;
  };
  const translate = (value) => {
    const normalized = normalizePageCopy(value);
    const fromFacts = facts.get(normalized);
    if (fromFacts) return fromFacts;
    const translated = effectivePageTranslation(translations, preservedSourceTerms, normalized);
    if (typeof translated === 'string' && translated.trim()) return translated;
    return fromFactParts(normalized) ?? value;
  };

  function localizeValue(value) {
    if (Array.isArray(value)) return value.map(localizeValue);
    if (value && typeof value === 'object') {
      const localized = Object.fromEntries(
        Object.entries(value).map(([key, child]) => [key, localizeValue(child)]),
      );
      if (localized['@type'] === 'WebSite') localized.inLanguage = locale;
      const faqField = TRANSLATED_FAQ_FIELDS[localized['@type']];
      if (faqField && typeof localized[faqField] === 'string') localized[faqField] = translate(localized[faqField]);
      return localized['@type'] === 'FAQPage' ? faqPageFromVisible(localized, html) : localized;
    }
    if (typeof value !== 'string' || !value.startsWith(profile.origin)) return value;
    try {
      const url = new URL(value);
      const relativePath = url.pathname.replace(/^\/+/, '');
      if (excluded.test(relativePath)) return value;
      url.pathname = localizedPath(url.pathname, locale, profile);
      return url.toString();
    } catch {
      return value;
    }
  }

  return html.replace(
    /(<script\b[^>]*type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/gi,
    (full, open, body, close) => {
      try {
        return `${open}${JSON.stringify(localizeValue(JSON.parse(body))).replace(/</g, '\\u003c')}${close}`;
      } catch {
        return full;
      }
    },
  );
}

function localizedUrl(canonicalPath, locale) {
  return `${profile.origin}${localizedPath(canonicalPath, locale, profile)}`;
}

function hreflangMarkup(route) {
  return hreflangAlternates(route, profile, locations, routesDocument.routes || [])
    .map(({ lang, href }) => `<link rel="alternate" hreflang="${lang}" href="${href}">`)
    .join('');
}

function localizeHtml(source, route, locale) {
  const copyPath = translationPath(route);
  const canonicalUrl = localizedUrl(route.canonicalPath, locale);
  const translations = {
    ...(i18n.translations?.[i18n.defaultLanguage] || {}),
    ...(i18n.translations?.[locale] || {}),
  };

  let html = source
    .replace(
      /(<html\b[^>]*\blang=)(["'])[^"']*\2/i,
      `$1"${localeHtmlLang(locale, route.canonicalPath, locations)}"`,
    )
    .replace(
      /<link rel="canonical" href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${canonicalUrl}">${hreflangMarkup(route)}`,
    )
    .replace(/(<meta property="og:url" content=")[^"]*(">)/i, (_match, open, close) => `${open}${canonicalUrl}${close}`);

  html = replaceTranslatedElements(html, translations);
  if (!untranslatedHoursCopy.has(locale)) untranslatedHoursCopy.set(locale, new Set());
  html = localizeHoursCopy(
    html,
    locale,
    pageTranslationsFor(pageI18n, locale, { canonicalPath: copyPath, profileId: profile.id }),
    untranslatedHoursCopy.get(locale),
  );
  if (locale !== profile.defaultLocale) {
    if (!untranslatedFactCopy.has(locale)) untranslatedFactCopy.set(locale, new Set());
    html = localizeFactCopy(html, factLookupFor(locale, copyPath), untranslatedFactCopy.get(locale));
  }
  html = localizePageCopy(html, locale, pageI18n, {
    canonicalPath: copyPath,
    profileId: profile.id,
  });
  html = localizeStructuredData(html, locale, copyPath);
  html = prefixInternalLinks(html, locale);
  return html;
}

function writeLocalizedRoutes() {
  if (!profile.localizedRoutes) return;

  const regionalRoutes = compileRegionalHtmlRoutes(
    distDir,
    profile,
    routesDocument.routes || [],
  );
  for (const route of regionalRoutes) {
    if (!routeIsIncluded(route)) continue;
    const sourcePath = routeOutputPath(route);
    if (!route.outputFile || !fs.existsSync(sourcePath)) continue;
    const source = fs.readFileSync(sourcePath, 'utf8');

    fs.writeFileSync(
      sourcePath,
      localizeHtml(source, route, profile.defaultLocale),
      'utf8',
    );

    for (const locale of profile.locales) {
      if (locale === profile.defaultLocale) continue;
      const destination = path.join(distDir, localizedOutputFile(route, locale, profile));
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, localizeHtml(source, route, locale), 'utf8');
    }
  }
  reportUntranslatedHoursCopy();
  reportUntranslatedFactCopy();
}

function reportUntranslatedFactCopy() {
  for (const [locale, values] of untranslatedFactCopy) {
    if (!values.size) continue;
    console.warn(
      `[local-facts] ${locale}: ${values.size} local fact or group page text(s) have no translation in the CMS and show in English: `
      + [...values].map((value) => JSON.stringify(value)).join(', '),
    );
  }
}

function reportUntranslatedHoursCopy() {
  for (const [locale, values] of untranslatedHoursCopy) {
    if (!values.size) continue;
    console.warn(
      `[hours-copy] ${locale}: ${values.size} venue hours string(s) have no translation and show in English: `
      + [...values].map((value) => JSON.stringify(value)).join(', '),
    );
  }
}

function removeExternalLocationArtifacts() {
  for (const route of otherSiteRoutes()) {
    for (const locale of profile.locales) {
      fs.rmSync(path.join(distDir, localizedOutputFile(route, locale, profile)), { force: true });
    }
  }

  for (const location of locations) {
    if (isInternalLocation(location, profile)) continue;

    const generatedPaths = [
      path.join(distDir, `${location.slug}.html`),
      path.join(distDir, location.slug),
      path.join(distDir, 'group-form-thank-you', location.slug),
      path.join(distDir, 'groups', 'inquire', location.slug),
      ...profile.locales.flatMap((locale) => [
        path.join(distDir, locale, `${location.slug}.html`),
        path.join(distDir, locale, location.slug),
      ]),
    ];

    for (const generatedPath of generatedPaths) {
      if (fs.existsSync(generatedPath)) {
        fs.rmSync(generatedPath, { force: true, recursive: true });
      }
    }
  }
}

// AI assistants and crawlers guess URLs like /locations/dallas and /book
// (seen in the agent visit log). Send them to the venue page, on whichever
// site has it, and anything else under /locations, or /book, to the venue
// list. The wildcard is written after the exact rules, so it only catches the
// rest.
function agentGuessRedirects(venues = locations, siteProfile = profile) {
  const rules = [];
  for (const location of venues) {
    const target = isInternalLocation(location, siteProfile)
      ? `/${location.slug}`
      : String(location.counterpartUrl || '').trim() || `${siteProfile.counterpartOrigin}/${location.slug}`;
    rules.push(`/locations/${location.slug} ${target} 301`, `/locations/${location.slug}/ ${target} 301`);
  }
  rules.push('/book /locations 301', '/book/ /locations 301', '/locations/* /locations 301');
  return rules;
}

function writeProfileRedirects() {
  const redirectsPath = path.join(distDir, '_redirects');
  if (!fs.existsSync(redirectsPath)) return;
  let redirects = fs.readFileSync(redirectsPath, 'utf8')
    .replaceAll('https://timemission.eu', 'https://www.timemission.eu');

  const internalRedirectTargets = new Map(
    locations
      .filter((location) => isInternalLocation(location, profile))
      .map((location) => [`${profile.origin}/${location.slug}`, `/${location.slug}`]),
  );
  redirects = redirects
    .split('\n')
    .map((line) => {
      const [source, target, ...rest] = line.trim().split(/\s+/);
      const localTarget = internalRedirectTargets.get(target);
      if (!localTarget) return line;
      if (source === localTarget) return null;
      return [source, localTarget, ...rest].join(' ');
    })
    .filter((line) => line !== null)
    .join('\n');

  const externalLocations = locations.filter((location) => !isInternalLocation(location, profile));
  const externalRoutes = new Map(
    externalLocations.map((location) => [
      `/${location.slug}`,
      String(location.counterpartUrl || '').trim(),
    ]),
  );
  for (const route of routesDocument.routes || []) {
    const location = locationForCanonicalPath(route.canonicalPath, locations);
    if (location && !isInternalLocation(location, profile)) {
      externalRoutes.set(route.canonicalPath, String(location.counterpartUrl || '').trim());
    }
  }

  for (const route of otherSiteRoutes()) {
    externalRoutes.set(route.canonicalPath, '');
  }

  const regionalRedirects = [];
  const counterpartProfile = resolveSiteProfile({ TM_SITE_PROFILE: profile.id === 'eu' ? 'us' : 'eu' });
  for (const [canonicalPath, counterpartUrl] of externalRoutes) {
    const target = counterpartUrl || `${profile.counterpartOrigin}${canonicalPath}`;
    // Pages matches redirect sources exactly, so `/antwerp/` would otherwise 404
    // on the US site instead of following `/antwerp` to the EU site.
    const pushRegional = (source, destination) => {
      regionalRedirects.push(`${source} ${destination} 301`);
      if (source !== '/') regionalRedirects.push(`${source}/ ${destination} 301`);
    };
    pushRegional(canonicalPath, target);
    // Include counterpart-only locales too (e.g. /nl/eindhoven arriving on the
    // US site), so those land on the localized counterpart page instead of a 404.
    const redirectLocales = new Set([...profile.locales, ...counterpartProfile.locales]);
    for (const locale of redirectLocales) {
      if (locale === profile.defaultLocale) continue;
      const localizedTarget = new URL(target);
      if (localizedTarget.origin === profile.counterpartOrigin && counterpartProfile.locales.includes(locale)) {
        localizedTarget.pathname = localizedPath(localizedTarget.pathname, locale, counterpartProfile);
      }
      pushRegional(`/${locale}${canonicalPath}`, localizedTarget.toString());
    }
  }
  const aliases = [
    ...(routesDocument.aliases || []),
    ...(routesDocument.routes || []).flatMap(route => (route.redirectSources || []).map(source => ({ source, target: route.canonicalPath, status: route.status || 301 }))),
  ];
  for (const alias of aliases) {
    if (!alias.source.startsWith('/') || !alias.target.startsWith('/')) continue;
    for (const locale of profile.locales.filter(locale => locale !== profile.defaultLocale)) {
      const location = locationForCanonicalPath(alias.target, locations);
      const destinationProfile = location && !isInternalLocation(location, profile) ? counterpartProfile : profile;
      const destinationLocale = destinationProfile.locales.includes(locale) ? locale : destinationProfile.defaultLocale;
      const targetPath = localizedPath(alias.target, destinationLocale, destinationProfile);
      const target = destinationProfile === profile ? targetPath : `${destinationProfile.origin}${targetPath}`;
      regionalRedirects.push(`/${locale}${alias.source} ${target} ${alias.status || 301}`);
    }
  }
  regionalRedirects.push(...agentGuessRedirects());
  const lines = [...new Set(regionalRedirects), ...redirects.split('\n')];
  // Pages counts all rules following the first wildcard against its dynamic limit.
  const dynamic = lines.filter(line => /[*:]/.test(line.trim().split(/\s+/)[0]) && !line.startsWith('#'));
  const staticLines = lines.filter(line => !dynamic.includes(line));
  fs.writeFileSync(redirectsPath, [...staticLines, ...dynamic, ''].join('\n'), 'utf8');
}

function writeProfileRobots() {
  const robotsPath = path.join(distDir, 'robots.txt');
  if (!fs.existsSync(robotsPath)) return;
  const robots = fs.readFileSync(robotsPath, 'utf8')
    .replace(/https:\/\/www\.timemission\.(?:com|eu)/g, profile.origin);
  fs.writeFileSync(robotsPath, robots, 'utf8');
}

function writeProfileMarker() {
  const markerPath = path.join(distDir, 'data/site-profile.json');
  fs.mkdirSync(path.dirname(markerPath), { recursive: true });
  const turnstileSiteKey = String(process.env.PUBLIC_TURNSTILE_SITE_KEY || '').trim();
  fs.writeFileSync(markerPath, `${JSON.stringify({
    profile: profile.id,
    origin: profile.origin,
    pagesProject: profile.pagesProject,
    locales: profile.locales,
    deploymentReady: /^(1|true)$/i.test(String(process.env.TM_DEPLOYMENT_BUILD || '')),
    turnstileSiteKeyHash: turnstileSiteKey
      ? crypto.createHash('sha256').update(turnstileSiteKey).digest('hex')
      : null,
    // Set by scripts/release.mjs so post-deploy checks can confirm what is live.
    commit: String(process.env.TM_RELEASE_COMMIT || '').trim() || null,
    // Set by scripts/build-site-output.mjs when the build reads CMS content. The
    // CMS treats changes saved after this time as not live yet.
    contentAsOf: String(process.env.TM_CONTENT_AS_OF || '').trim() || null,
  }, null, 2)}\n`);
}

removeExternalLocationArtifacts();
writeLocalizedRoutes();
writeProfileRedirects();
writeProfileRobots();
writeProfileMarker();
console.log(
  `[site-profile] finalized ${profile.id} artifact for ${profile.origin}` +
    (profile.localizedRoutes ? ` with ${profile.locales.length} locale(s)` : ''),
);
