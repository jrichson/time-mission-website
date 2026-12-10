/**
 * Ensures Astro pages adopt SiteLayout and SiteLayout retains required chrome imports.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const errors = [];

function walk(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(fullPath, files);
    else if (entry.name.endsWith('.astro')) files.push(fullPath);
  }
  return files;
}

const pagesDir = path.join(root, 'src', 'pages');
const pageFiles = walk(pagesDir);
if (!pageFiles.length) errors.push('no src/pages/**/*.astro files found');

const partialsDir = path.join(root, 'src', 'partials');
if (fs.existsSync(partialsDir)) {
  for (const name of fs.readdirSync(partialsDir)) {
    if (name.endsWith('-after.frag.txt')) {
      errors.push(`src/partials/${name}: after-fragments should move to page modules or SiteLayout slots`);
    }
  }
}

const importLayoutRe = /import\s+SiteLayout\s+from\s+['"][^'"]+SiteLayout\.astro['"]/;
const definePageImportRe = /import\s+\{\s*definePage\s*\}\s+from\s+['"][^'"]*\/lib\/define-page['"]/;
const definePageCallRe = /\bdefinePage\s*\(\s*\{/;
const locationPageShellImportRe = /import\s+\{[^}]*build(?:Open|ComingSoon)LocationPage[^}]*\}\s+from\s+['"][^'"]*\/lib\/location-page-shell['"]/;
const locationPageShellCallRe = /\bbuild(?:Open|ComingSoon)LocationPage\s*\(/;
const locationPageShellComponentRe = /<(?:Open|ComingSoon)LocationPageShell\b[^>]*\bcityPage=\{cityPage\}/;
const educatorPageShellRe = /import\s+EducatorPage\s+from\s+['"][^'"]+EducatorPage\.astro['"][\s\S]*<EducatorPage\b/;
const creatorPageShellRe = /import\s+CreatorPage\s+from\s+['"][^'"]+CreatorPage\.astro['"][\s\S]*<CreatorPage\b/;
const holidayPartyPageShellRe = /import\s+HolidayPartyPage\s+from\s+['"][^'"]+HolidayPartyPage\.astro['"][\s\S]*<HolidayPartyPage\b/;
const localGroupPageShellRe = /import\s+LocalGroupPage\s+from\s+['"][^'"]+LocalGroupPage\.astro['"][\s\S]*<LocalGroupPage\b/;
const staffSignupPageShellRe = /import\s+StaffSignupPage\s+from\s+['"][^'"]+StaffSignupPage\.astro['"][\s\S]*<StaffSignupPage\b/;
const seoLandingPageShellRe = /import\s+SeoLandingPage\s+from\s+['"][^'"]+SeoLandingPage\.astro['"][\s\S]*<SeoLandingPage\b/;
// Thin page shells added with the opening-offer template and the v2 offer and sign-up pages.
// OpeningOfferPage and BonusOfferPage wrap LocationPromotionPage and CampaignPage; the rest
// set their own canonical path and are checked below.
const namedPageShellRes = ['OpeningOfferPage', 'BonusOfferPage', 'LocationPromosPage', 'ComingSoonSignupPage']
  .map((name) => new RegExp(`import\\s+${name}\\s+from\\s+['"][^'"]+${name}\\.astro['"][\\s\\S]*<${name}\\b`));
const locationPromotionPageShellRe = /import\s+LocationPromotionPage\s+from\s+['"][^'"]+LocationPromotionPage\.astro['"][\s\S]*<LocationPromotionPage\b/;

function hasDefinePageSource(text) {
  return (definePageImportRe.test(text) && definePageCallRe.test(text))
    || (locationPageShellImportRe.test(text) && locationPageShellCallRe.test(text));
}

function hasCanonicalSpread(text) {
  return text.includes('canonicalPath={page.canonicalPath}')
    || text.includes('canonicalPath={cityPage.page.canonicalPath}');
}

function usesPageShell(text) {
  return locationPageShellComponentRe.test(text)
    || educatorPageShellRe.test(text)
    || creatorPageShellRe.test(text)
    || holidayPartyPageShellRe.test(text)
    || localGroupPageShellRe.test(text)
    || locationPromotionPageShellRe.test(text)
    || staffSignupPageShellRe.test(text)
    || seoLandingPageShellRe.test(text)
    || namedPageShellRes.some((re) => re.test(text));
}

/** Pages that intentionally omit SiteLayout but still declare page metadata. */
const standalonePageRels = new Set(['src/pages/contact-thank-you.astro']);

for (const file of pageFiles) {
  const rel = path.relative(root, file).split(path.sep).join('/');
  const text = fs.readFileSync(file, 'utf8');
  const hasShellComponent = usesPageShell(text);

  if (!hasDefinePageSource(text) && !hasShellComponent) {
    errors.push(`${rel}: must use definePage directly or through an approved page shell`);
  }

  if (standalonePageRels.has(rel)) {
    if (!/import\s+SiteHead\s+from\s+['"][^'"]+SiteHead\.astro['"]/.test(text)) {
      errors.push(`${rel}: standalone page must import SiteHead`);
    }
    if (!text.includes('<SiteHead canonicalPath={page.canonicalPath}')) {
      errors.push(`${rel}: SiteHead must use canonicalPath={page.canonicalPath}`);
    }
    continue;
  }

  if (!importLayoutRe.test(text) && !hasShellComponent) {
    errors.push(`${rel}: missing \`import SiteLayout from "...SiteLayout.astro"\` or an approved page shell component`);
  }
  if (!hasCanonicalSpread(text) && !hasShellComponent) {
    errors.push(`${rel}: SiteLayout or approved page shell must set canonicalPath={page.canonicalPath}`);
  }
}

const layoutFile = path.join(root, 'src', 'layouts', 'SiteLayout.astro');
if (!fs.existsSync(layoutFile)) {
  errors.push('src/layouts/SiteLayout.astro missing');
} else {
  const layout = fs.readFileSync(layoutFile, 'utf8');
  const requiredImports = ['SiteHead', 'SiteScripts', 'TicketPanel', 'SiteNav', 'MobileMenu', 'LocationOverlay', 'SiteFooter'];
  for (const name of requiredImports) {
    const re = new RegExp(`import\\s+${name}\\s+from\\s+['"][^'"]+/${name}\\.astro['"]`);
    if (!re.test(layout)) {
      errors.push(`SiteLayout.astro: missing \`import ${name} from \".../${name}.astro\"\``);
    }
  }
}

for (const shellRel of [
  path.join('src', 'components', 'OpenLocationPageShell.astro'),
  path.join('src', 'components', 'ComingSoonLocationPageShell.astro'),
]) {
  const shellFile = path.join(root, shellRel);
  if (!fs.existsSync(shellFile)) {
    errors.push(`${shellRel}: missing location page shell component`);
    continue;
  }
  const shell = fs.readFileSync(shellFile, 'utf8');
  if (!importLayoutRe.test(shell)) {
    errors.push(`${shellRel}: missing \`import SiteLayout from "...SiteLayout.astro"\``);
  }
  if (!shell.includes('canonicalPath={cityPage.page.canonicalPath}')) {
    errors.push(`${shellRel}: SiteLayout must use canonicalPath={cityPage.page.canonicalPath}`);
  }
}

for (const shellRel of [
  path.join('src', 'components', 'EducatorPage.astro'),
  path.join('src', 'components', 'CreatorPage.astro'),
  path.join('src', 'components', 'HolidayPartyPage.astro'),
  path.join('src', 'components', 'LocalGroupPage.astro'),
  path.join('src', 'components', 'StaffSignupPage.astro'),
  path.join('src', 'components', 'SeoLandingPage.astro'),
  path.join('src', 'components', 'CampaignPage.astro'),
  path.join('src', 'components', 'LocationPromosPage.astro'),
  path.join('src', 'components', 'ComingSoonSignupPage.astro'),
]) {
  const shellFile = path.join(root, shellRel);
  if (!fs.existsSync(shellFile)) {
    errors.push(`${shellRel}: missing page shell component`);
    continue;
  }
  const shell = fs.readFileSync(shellFile, 'utf8');
  if (!importLayoutRe.test(shell)) {
    errors.push(`${shellRel}: missing \`import SiteLayout from "...SiteLayout.astro"\``);
  }
  if (!hasDefinePageSource(shell)) {
    errors.push(`${shellRel}: must define its canonical page path`);
  }
  if (!shell.includes('canonicalPath={page.canonicalPath}')) {
    errors.push(`${shellRel}: SiteLayout must use canonicalPath={page.canonicalPath}`);
  }
}

const locationPromotionShellRel = path.join('src', 'components', 'LocationPromotionPage.astro');
const locationPromotionShellFile = path.join(root, locationPromotionShellRel);
if (!fs.existsSync(locationPromotionShellFile)) {
  errors.push(`${locationPromotionShellRel}: missing location promotion page shell component`);
} else {
  const shell = fs.readFileSync(locationPromotionShellFile, 'utf8');
  if (!importLayoutRe.test(shell)) {
    errors.push(`${locationPromotionShellRel}: missing \`import SiteLayout from "...SiteLayout.astro"\``);
  }
  if (!hasDefinePageSource(shell)) {
    errors.push(`${locationPromotionShellRel}: must define its canonical page path`);
  }
  if (!shell.includes('canonicalPath={page.canonicalPath}')) {
    errors.push(`${locationPromotionShellRel}: SiteLayout must use canonicalPath={page.canonicalPath}`);
  }
}

if (errors.length) {
  console.error('Component usage check failed:');
  for (const e of errors) console.error(`- ${e}`);
  process.exit(1);
}

console.log(`Component usage check passed for ${pageFiles.length} pages.`);
